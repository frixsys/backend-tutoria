import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import migrarEsquema from '../data/migrate-esquema.js';
import RecuperacionContrasena from '../models/RecuperacionContrasena.js';
import InvitacionCoordinador from '../models/InvitacionCoordinador.js';
import { Usuario, sequelize } from '../models/relaciones.js';

const prefijo = randomUUID().slice(0, 8);
const correosCreados = [];
const invitacionesCreadas = [];
let servidor;
let base;
let preparado = false;

async function pedir(ruta, { method = 'GET', token, body, rawBody, headers: extra = {} } = {}) {
  const headers = { ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (rawBody !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = rawBody;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}${ruta}`, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, body: json };
}

before(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || randomUUID();
  await migrarEsquema();
  preparado = true;
  servidor = app.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  try {
    if (servidor) {
      await new Promise((resolve, reject) => servidor.close((err) => (err ? reject(err) : resolve())));
    }
    if (preparado) {
      if (correosCreados.length) {
        await Usuario.destroy({ where: { correo: correosCreados } });
      }
      if (invitacionesCreadas.length) {
        await InvitacionCoordinador.destroy({ where: { id: invitacionesCreadas } });
      }
    }
  } finally {
    await sequelize.close();
  }
});

test('registro, validaciones estrictas de ciclo y login real con JWT', async () => {
  const correo = `auth-${prefijo}@aloe.ulima.edu.pe`;
  const contrasena = `Clave-${prefijo}!1`;
  correosCreados.push(correo);

  // Rechaza dominio no institucional y ciclo inválido (booleano, cadena vacía, null)
  for (const cicloInvalido of ['', null, true, false, 0, 13]) {
    const invalido = await pedir('/api/auth/registro', {
      method: 'POST',
      body: {
        nombres: 'Lucía',
        apellidos: 'Prueba',
        correo,
        contrasena,
        confirmacion: contrasena,
        carrera: 'Ingeniería de Sistemas',
        ciclo: cicloInvalido,
      },
    });
    assert.equal(invalido.status, 400);
    assert.ok(invalido.body.detalles.ciclo);
  }

  const creado = await pedir('/api/auth/registro', {
    method: 'POST',
    body: {
      nombres: 'Lucía',
      apellidos: 'Prueba',
      correo,
      contrasena,
      confirmacion: contrasena,
      carrera: 'Ingeniería de Sistemas',
      ciclo: '6',
    },
  });
  assert.equal(creado.status, 201);
  assert.equal(creado.body.correo, correo);
  assert.equal(Object.hasOwn(creado.body, 'passwordHash'), false);
  assert.equal(Object.hasOwn(creado.body, 'tokenVersion'), false);

  const duplicado = await pedir('/api/auth/registro', {
    method: 'POST',
    body: {
      nombres: 'Lucía',
      apellidos: 'Prueba',
      correo,
      contrasena,
      confirmacion: contrasena,
      carrera: 'Ingeniería de Sistemas',
      ciclo: 6,
    },
  });
  assert.equal(duplicado.status, 409);

  const login = await pedir('/api/auth/login', {
    method: 'POST',
    body: { correo, contrasena },
  });
  assert.equal(login.status, 200);
  assert.equal(typeof login.body.token, 'string');
  assert.equal(login.body.rol, 'estudiante');

  // Token sin exp es rechazado
  const sinExp = jwt.sign({ sub: creado.body.id }, process.env.JWT_SECRET, { algorithm: 'HS256' });
  assert.equal((await pedir('/api/auth/me', { token: sinExp })).status, 401);

  const identidad = await pedir('/api/auth/me', { token: login.body.token });
  assert.equal(identidad.status, 200);
  assert.equal(identidad.body.id, creado.body.id);
  assert.equal(identidad.headers.get('cache-control'), 'no-store');

  // Logout invalida el token previo
  const salida = await pedir('/api/auth/logout', { method: 'POST', token: login.body.token });
  assert.equal(salida.status, 200);
  assert.equal((await pedir('/api/auth/me', { token: login.body.token })).status, 401);
});

test('cuenta semilla u-001 puede iniciar sesión y editar su cuenta conservando /img/...', async () => {
  const login = await pedir('/api/auth/login', {
    method: 'POST',
    body: { correo: 'anita.alvarado@aloe.ulima.edu.pe', contrasena: 'Tutorias2026!' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.usuario.id, 'u-001');

  const actualizado = await pedir('/api/usuarios/me', {
    method: 'PATCH',
    token: login.body.token,
    body: { fotoUrl: '/img/u-001.jpg', celular: '987654321' },
  });
  assert.equal(actualizado.status, 200);
  assert.equal(actualizado.body.fotoUrl, '/img/u-001.jpg');

  const cicloInvalido = await pedir('/api/usuarios/me', {
    method: 'PATCH',
    token: login.body.token,
    body: { ciclo: false },
  });
  assert.equal(cicloInvalido.status, 400);
  assert.ok(cicloInvalido.body.detalles.ciclo);
});

test('cambio de contraseña, recuperación e invitación invalidan tokens previos y rechazan body null', async () => {
  const correo = `reset-${prefijo}@aloe.ulima.edu.pe`;
  const claveInicial = `Inicial-${prefijo}!1`;
  const claveNueva = `Nueva-${prefijo}!2`;
  const claveReset = `Reset-${prefijo}!3`;
  correosCreados.push(correo);

  await pedir('/api/auth/registro', {
    method: 'POST',
    body: {
      nombres: 'Mateo',
      apellidos: 'Seguridad',
      correo,
      contrasena: claveInicial,
      confirmacion: claveInicial,
      carrera: 'Ingeniería Industrial',
      ciclo: 4,
    },
  });

  const login1 = await pedir('/api/auth/login', {
    method: 'POST',
    body: { correo, contrasena: claveInicial },
  });
  assert.equal(login1.status, 200);

  const cambio = await pedir('/api/usuarios/me/contrasena', {
    method: 'PATCH',
    token: login1.body.token,
    body: { actual: claveInicial, nueva: claveNueva, confirmacion: claveNueva },
  });
  assert.equal(cambio.status, 200);
  // El JWT emitido antes del cambio queda invalidado
  assert.equal((await pedir('/api/auth/me', { token: login1.body.token })).status, 401);

  const login2 = await pedir('/api/auth/login', {
    method: 'POST',
    body: { correo, contrasena: claveNueva },
  });
  assert.equal(login2.status, 200);

  // Recuperación con token en BD también invalida JWT previo
  const usuario = await Usuario.findOne({ where: { correo } });
  const tokenRec = randomBytes(32).toString('hex');
  await RecuperacionContrasena.create({
    id: `rec-${prefijo}`,
    usuarioId: usuario.id,
    tokenHash: createHash('sha256').update(tokenRec).digest('hex'),
    expiraEn: new Date(Date.now() + 10 * 60 * 1000),
    utilizado: false,
  });

  const reset = await pedir('/api/auth/restablecer', {
    method: 'POST',
    body: { token: tokenRec, nueva: claveReset, confirmacion: claveReset },
  });
  assert.equal(reset.status, 200);
  assert.equal((await pedir('/api/auth/me', { token: login2.body.token })).status, 401);

  // Invitación de coordinador
  const correoCoord = `coord-${prefijo}@ulima.edu.pe`;
  const tokenInv = randomBytes(32).toString('hex');
  const invId = `inv-${prefijo}`;
  correosCreados.push(correoCoord);
  invitacionesCreadas.push(invId);
  await InvitacionCoordinador.create({
    id: invId,
    correo: correoCoord,
    tokenHash: createHash('sha256').update(tokenInv).digest('hex'),
    expiraEn: new Date(Date.now() + 10 * 60 * 1000),
    utilizado: false,
  });
  const regCoord = await pedir('/api/auth/registro-coordinador', {
    method: 'POST',
    body: {
      nombres: 'Elena',
      apellidos: 'Coordinadora',
      correo: correoCoord,
      contrasena: claveReset,
      confirmacion: claveReset,
      token: tokenInv,
    },
  });
  assert.equal(regCoord.status, 201);
  assert.deepEqual(regCoord.body.rol, ['coordinador']);

  // Body null no debe lanzar 500
  for (const ruta of ['/api/auth/recuperar', '/api/auth/restablecer', '/api/auth/registro-coordinador']) {
    const resNull = await pedir(ruta, { method: 'POST', rawBody: 'null' });
    assert.equal(resNull.status, 400);
  }
});

test('seguridad HTTP: 404 en JSON, JSON malformado controlado, cabeceras Helmet y CORS', async () => {
  const noExiste = await pedir('/api/ruta-inexistente');
  assert.equal(noExiste.status, 404);
  assert.match(noExiste.headers.get('content-type') || '', /application\/json/);
  assert.equal(noExiste.headers.get('x-content-type-options'), 'nosniff');

  const jsonMalo = await pedir('/api/auth/login', {
    method: 'POST',
    rawBody: '{bad json',
  });
  assert.equal(jsonMalo.status, 400);
  assert.equal(jsonMalo.body.error, 'El cuerpo de la petición no es un JSON válido.');

  const corsPermitido = await pedir('/api/health', {
    headers: { Origin: 'http://localhost:5173' },
  });
  assert.equal(corsPermitido.headers.get('access-control-allow-origin'), 'http://localhost:5173');

  const corsDenegado = await pedir('/api/health', {
    headers: { Origin: 'https://sitio-no-autorizado.example' },
  });
  assert.equal(corsDenegado.headers.get('access-control-allow-origin'), null);
});
