import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import migrarEsquema from '../data/migrate-esquema.js';
import { Usuario, sequelize } from '../models/relaciones.js';

const prefijo = randomUUID().slice(0, 8);
const ids = {
  estudiante: `${prefijo}-est`,
  bloqueado: `${prefijo}-bloq`,
};
let servidor;
let base;
let preparado = false;

function firmarToken(id, opciones = {}) {
  return jwt.sign({}, process.env.JWT_SECRET, {
    subject: id,
    algorithm: 'HS256',
    expiresIn: '15m',
    ...opciones,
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
  return { status: res.status, body: await res.json() };
}

before(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || randomUUID();
  await migrarEsquema();
  preparado = true;
  await Usuario.bulkCreate([
    {
      id: ids.estudiante,
      nombres: 'Camila',
      apellidos: 'TutorPrueba',
      correo: `${ids.estudiante}@aloe.ulima.edu.pe`,
      rol: ['estudiante'],
      carrera: 'Ingeniería de Sistemas',
      ciclo: 7,
      estado: 'activo',
    },
    {
      id: ids.bloqueado,
      nombres: 'Usuario',
      apellidos: 'Bloqueado',
      correo: `${ids.bloqueado}@aloe.ulima.edu.pe`,
      rol: ['estudiante', 'tutor'],
      estado: 'bloqueado',
    },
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
      await Usuario.destroy({ where: { id: Object.values(ids) } });
    }
  } finally {
    await sequelize.close();
  }
});

test('activación de perfil tutor, gestión de cursos y disponibilidad semanal', async () => {
  // Sin token o cuenta bloqueada
  assert.equal((await pedir('/api/tutores/mi-perfil')).status, 401);
  assert.equal((await pedir('/api/tutores/mi-perfil', { usuario: ids.bloqueado })).status, 403);
  // Estudiante sin rol tutor aún
  assert.equal((await pedir('/api/tutores/mi-perfil', { usuario: ids.estudiante })).status, 403);

  const activado = await pedir('/api/tutores/activar', {
    method: 'POST',
    usuario: ids.estudiante,
    body: {
      biografia: 'Tutoría de algoritmos y estructuras de datos con ejercicios prácticos.',
      modalidad: 'ambas',
      sedePreferencia: 'Pabellón O - Biblioteca',
    },
  });
  assert.equal(activado.status, 200);
  assert.equal(activado.body.perfilTutor.modalidad, 'ambas');
  assert.ok(activado.body.rol.includes('tutor'));

  const perfil = await pedir('/api/tutores/mi-perfil', { usuario: ids.estudiante });
  assert.equal(perfil.status, 200);
  assert.equal(perfil.body.id, ids.estudiante);

  const curso = await pedir('/api/tutores/cursos', {
    method: 'POST',
    usuario: ids.estudiante,
    body: {
      codigo: 'SI305',
      nombre: 'Estructuras de Datos',
      nivel: 'avanzado',
      experiencia: '2 ciclos como asesor académico',
    },
  });
  assert.equal(curso.status, 201);
  assert.equal(curso.body.codigo, 'SI305');

  const recurrente = await pedir('/api/tutores/disponibilidad/recurrente', {
    method: 'PUT',
    usuario: ids.estudiante,
    body: {
      bloques: [
        { dia: 'lunes', horaInicio: '14:00', horaFin: '16:00' },
        { dia: 'miercoles', horaInicio: '10:00', horaFin: '12:00' },
      ],
    },
  });
  assert.equal(recurrente.status, 200);
  assert.equal(recurrente.body.length, 2);

  const excepcion = await pedir('/api/tutores/disponibilidad/excepciones', {
    method: 'POST',
    usuario: ids.estudiante,
    body: { fecha: '2030-01-07', horaInicio: '14:00', horaFin: '15:00' },
  });
  assert.equal(excepcion.status, 201);

  const bajaExcepcion = await pedir(`/api/tutores/disponibilidad/excepciones/${excepcion.body.id}`, {
    method: 'DELETE',
    usuario: ids.estudiante,
  });
  assert.equal(bajaExcepcion.status, 200);
});
