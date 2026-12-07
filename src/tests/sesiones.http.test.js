import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import migrarEsquema from '../data/migrate-esquema.js';
import { BloqueDisponibilidad, CursoTutor, PerfilTutor, Sesion, Usuario, sequelize } from '../models/relaciones.js';

const prefijo = randomUUID().slice(0, 8);
const ids = {
  tutor: `${prefijo}-tutor`,
  estudiante1: `${prefijo}-est1`,
  estudiante2: `${prefijo}-est2`,
};
const sesionesCreadas = [];
let servidor;
let base;
let preparado = false;

function firmarToken(id) {
  return jwt.sign({}, process.env.JWT_SECRET, {
    subject: id,
    algorithm: 'HS256',
    expiresIn: '15m',
  });
}

async function pedir(ruta, { method = 'GET', usuario, token, body } = {}) {
  const headers = {};
  const bearer = token ?? (usuario ? firmarToken(usuario) : null);
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${base}${ruta}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
}

before(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || randomUUID();
  await migrarEsquema();
  preparado = true;

  await Usuario.bulkCreate([
    {
      id: ids.tutor,
      nombres: 'Gabriel',
      apellidos: 'TutorHttp',
      correo: `${ids.tutor}@aloe.ulima.edu.pe`,
      rol: ['estudiante', 'tutor'],
      fotoUrl: '/img/u-003.jpg',
      estado: 'activo',
    },
    {
      id: ids.estudiante1,
      nombres: 'Valeria',
      apellidos: 'EstudianteUno',
      correo: `${ids.estudiante1}@aloe.ulima.edu.pe`,
      rol: ['estudiante'],
      estado: 'activo',
    },
    {
      id: ids.estudiante2,
      nombres: 'Andrés',
      apellidos: 'EstudianteDos',
      correo: `${ids.estudiante2}@aloe.ulima.edu.pe`,
      rol: ['estudiante'],
      estado: 'activo',
    },
  ]);

  await PerfilTutor.create({ tutorId: ids.tutor, activo: true, modalidad: 'remota' });
  await CursoTutor.create({ tutorId: ids.tutor, codigo: 'MA201', nombre: 'Cálculo II' });
  // Lunes 2030-01-07 y Martes 2030-01-08; excepción el 2030-01-14
  await BloqueDisponibilidad.bulkCreate([
    { tutorId: ids.tutor, tipo: 'recurrente', dia: 'lunes', horaInicio: '10:00', horaFin: '12:00', estado: 'libre' },
    { tutorId: ids.tutor, tipo: 'recurrente', dia: 'martes', horaInicio: '10:00', horaFin: '12:00', estado: 'libre' },
    { tutorId: ids.tutor, tipo: 'excepcion', dia: 'lunes', fecha: '2030-01-14', horaInicio: '10:00', horaFin: '11:00', estado: 'no-disponible' },
  ]);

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
      if (sesionesCreadas.length) {
        await Sesion.destroy({ where: { codigo: sesionesCreadas } });
      }
      await Usuario.destroy({ where: { id: Object.values(ids) } });
    }
  } finally {
    await sequelize.close();
  }
});

test('agenda HTTP: valida disponibilidad real, excepciones y protege bloque original en horario-propuesto', async () => {
  // Token consistente: token sin exp es rechazado también en /api/sesiones
  const sinExp = jwt.sign({ id: ids.estudiante1 }, process.env.JWT_SECRET, { algorithm: 'HS256' });
  assert.equal((await pedir('/api/sesiones', { token: sinExp })).status, 401);

  // Fuera de disponibilidad recurrente (miércoles 2030-01-09 no tiene bloque)
  const fueraDisp = await pedir('/api/sesiones', {
    method: 'POST',
    usuario: ids.estudiante1,
    body: {
      tutorId: ids.tutor,
      curso: { codigo: 'MA201' },
      tema: 'Repaso de ecuaciones diferenciales',
      modalidad: 'remota',
      fecha: '2030-01-09',
      horaInicio: '10:00',
      horaFin: '11:00',
    },
  });
  assert.equal(fueraDisp.status, 422);

  // Bloqueado por excepción (lunes 2030-01-14 10:00-11:00)
  const conExcepcion = await pedir('/api/sesiones', {
    method: 'POST',
    usuario: ids.estudiante1,
    body: {
      tutorId: ids.tutor,
      curso: { codigo: 'MA201' },
      tema: 'Repaso de ecuaciones diferenciales',
      modalidad: 'remota',
      fecha: '2030-01-14',
      horaInicio: '10:00',
      horaFin: '11:00',
    },
  });
  assert.equal(conExcepcion.status, 422);

  // Solicitud válida (lunes 2030-01-07 10:00-11:00)
  const creada = await pedir('/api/sesiones', {
    method: 'POST',
    usuario: ids.estudiante1,
    body: {
      tutorId: ids.tutor,
      curso: { codigo: 'MA201' },
      tema: 'Repaso de ecuaciones diferenciales',
      modalidad: 'remota',
      fecha: '2030-01-07',
      horaInicio: '10:00',
      horaFin: '11:00',
    },
  });
  assert.equal(creada.status, 201);
  const { codigo } = creada.body;
  sesionesCreadas.push(codigo);

  // Aceptar solicitud -> programada
  const aceptada = await pedir(`/api/sesiones/${codigo}/aceptar`, {
    method: 'POST',
    usuario: ids.tutor,
  });
  assert.equal(aceptada.status, 200);
  assert.equal(aceptada.body.estado, 'programada');

  // Reprogramar a martes 2030-01-08 -> horario-propuesto
  const propuesta = await pedir(`/api/sesiones/${codigo}/proponer-horario`, {
    method: 'POST',
    usuario: ids.estudiante1,
    body: { fecha: '2030-01-08', horaInicio: '10:00', horaFin: '11:00', mensaje: '¿Mejor el martes?' },
  });
  assert.equal(propuesta.status, 200);
  assert.equal(propuesta.body.estado, 'horario-propuesto');

  // Otro estudiante NO puede reservar lunes 2030-01-07 10:00-11:00 mientras esté pendiente la reprogramación
  const dobleReserva = await pedir('/api/sesiones', {
    method: 'POST',
    usuario: ids.estudiante2,
    body: {
      tutorId: ids.tutor,
      curso: { codigo: 'MA201' },
      tema: 'Consulta de integrales múltiples',
      modalidad: 'remota',
      fecha: '2030-01-07',
      horaInicio: '10:00',
      horaFin: '11:00',
    },
  });
  assert.equal(dobleReserva.status, 409);

  // Rechazar propuesta devuelve la sesión a programada en su bloque original
  const rechazada = await pedir(`/api/sesiones/${codigo}/propuesta/rechazar`, {
    method: 'POST',
    usuario: ids.tutor,
  });
  assert.equal(rechazada.status, 200);
  assert.equal(rechazada.body.estado, 'programada');
  assert.equal(rechazada.body.fecha, '2030-01-07');
  assert.equal(rechazada.body.tutor.fotoUrl, '/img/u-003.jpg');
});
