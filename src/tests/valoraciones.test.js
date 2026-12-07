import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import migrarEsquema from '../data/migrate-esquema.js';
import { CierreSesion, CursoTutor, PerfilTutor, Sesion, Usuario, Valoracion, sequelize } from '../models/relaciones.js';

const prefijo = randomUUID().slice(0, 8);
const curso = `HU6${prefijo.toUpperCase()}`;
const otroCurso = `${curso}B`;
const ids = {
  estudiante: `${prefijo}-estudiante`,
  otro: `${prefijo}-otro`,
  bloqueado: `${prefijo}-bloqueado`,
  tutorA: `${prefijo}-tutor-a`,
  tutorB: `${prefijo}-tutor-b`,
  tutorC: `${prefijo}-tutor-c`,
  tutorD: `${prefijo}-tutor-d`,
  tutorE: `${prefijo}-tutor-e`,
  tutorResenas: `${prefijo}-resenas`,
  tutorConcurrente: `${prefijo}-tutor-concurrente`,
};
const sesiones = [];
const aspectos = { claridad: 4, puntualidad: 5, dominio: 3 };
let servidor;
let base;
let preparado = false;

function token(id, opciones = {}) {
  return jwt.sign({}, process.env.JWT_SECRET, { subject: id, expiresIn: '5m', ...opciones });
}

async function pedir(ruta, { method = 'GET', usuario, autorizacion, body } = {}) {
  const headers = {};
  if (usuario) headers.Authorization = `Bearer ${token(usuario)}`;
  if (autorizacion) headers.Authorization = autorizacion;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const respuesta = await fetch(`${base}${ruta}`, { method, headers, body: JSON.stringify(body) });
  return { status: respuesta.status, body: respuesta.status === 204 ? null : await respuesta.json() };
}

async function sesion(sufijo, {
  tutor = ids.tutorResenas, codigoCurso = curso, estado = 'realizada', asistencia = true,
  dias = 1, conCierre = true, finalizado = true,
} = {}) {
  const codigo = `${prefijo}-${sufijo}`;
  await Sesion.create({
    codigo, tutorId: tutor, estudianteId: ids.estudiante,
    cursoCodigo: codigoCurso, cursoNombre: 'Curso de prueba', estado,
    tema: 'Repaso de prueba', modalidad: 'remota', fecha: '2026-01-05', horaInicio: '16:00', horaFin: '17:00',
  });
  sesiones.push(codigo);
  if (conCierre) {
    await CierreSesion.create({
      sesionCodigo: codigo, asistenciaEstudiante: asistencia, asistenciaTutor: true,
      estadoFinal: estado, finalizado, cerradoEn: new Date(Date.now() - dias * 86_400_000),
    });
  }
  return codigo;
}

const privadas = '/api/valoraciones';
const publicar = '/api/valoraciones/tutores';

function calificar(sesionCodigo, opciones = {}) {
  return pedir(privadas, {
    method: 'POST',
    usuario: ids.estudiante,
    body: { sesionCodigo, puntaje: 5, aspectos, comentario: '  Buen repaso.  ', ...opciones },
  });
}

before(async () => {
  process.env.JWT_SECRET = randomUUID();
  await migrarEsquema();
  preparado = true;
  await Usuario.bulkCreate(Object.entries(ids).map(([nombre, id]) => ({
    id, nombres: nombre, apellidos: 'HU6', correo: `${id}@example.test`,
    rol: [nombre.startsWith('tutor') ? 'tutor' : 'estudiante'],
    estado: nombre === 'bloqueado' ? 'bloqueado' : 'activo',
    carrera: nombre === 'tutorB' ? 'Industrial' : 'Sistemas',
  })));
  await PerfilTutor.bulkCreate(['tutorA', 'tutorB', 'tutorC', 'tutorD', 'tutorE', 'tutorResenas', 'tutorConcurrente'].map((nombre) => ({
    tutorId: ids[nombre], activo: nombre !== 'tutorD',
    promedio: 5, totalResenas: 100,
  })));
  await CursoTutor.bulkCreate(['tutorA', 'tutorB', 'tutorC', 'tutorD', 'tutorE'].flatMap((nombre) => (
    [curso, `${curso}X`].map((codigo) => ({ tutorId: ids[nombre], codigo, nombre: 'Curso de prueba' }))
  )));
  servidor = app.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  try {
    if (servidor) await new Promise((resolve, reject) => servidor.close((error) => {
      if (error) reject(error);
      else resolve();
    }));
    if (preparado) {
      await Valoracion.destroy({ where: { sesionCodigo: sesiones } });
      await Sesion.destroy({ where: { codigo: sesiones } });
      await Usuario.destroy({ where: { id: Object.values(ids) } });
    }
  } finally {
    await sequelize.close();
  }
});

test('las rutas de estado existentes siguen respondiendo', async () => {
  for (const ruta of ['/', '/api/health']) {
    assert.equal((await pedir(ruta)).body.estado, 'ok');
  }
});

test('las rutas privadas validan token, cuenta activa y rol', async () => {
  const ruta = `${privadas}/mis-calificaciones`;
  assert.equal((await pedir(ruta)).status, 401);
  assert.equal((await pedir(ruta, { autorizacion: 'Bearer invalido' })).status, 401);
  const vencido = token(ids.estudiante, { expiresIn: -1 });
  assert.equal((await pedir(ruta, { autorizacion: `Bearer ${vencido}` })).status, 401);
  assert.equal((await pedir(ruta, { usuario: ids.bloqueado })).status, 403);
  assert.equal((await pedir(ruta, { usuario: ids.tutorA })).status, 403);
});

test('solo el estudiante de la sesión realizada y cerrada puede calificarla una vez', async () => {
  const codigo = await sesion('alta');
  assert.equal((await calificar(codigo, { puntaje: 6 })).status, 400);
  assert.equal((await calificar(codigo, { aspectos: { claridad: 5 } })).status, 400);
  assert.equal((await calificar(codigo, { autorId: ids.otro })).status, 400);
  assert.equal((await pedir(privadas, {
    method: 'POST', usuario: ids.otro, body: { sesionCodigo: codigo, puntaje: 5, aspectos },
  })).status, 404);
  for (const [sufijo, opciones] of [
    ['sin-cierre', { conCierre: false }],
    ['borrador', { finalizado: false }],
    ['programada', { estado: 'programada' }],
    ['ausencia', { asistencia: false }],
    ['vencida', { dias: 8 }],
  ]) {
    assert.equal((await calificar(await sesion(sufijo, opciones))).status, 409);
  }
  const resultados = await Promise.all([calificar(codigo), calificar(codigo)]);
  assert.deepEqual(resultados.map(({ status }) => status).sort(), [201, 409]);
  const creada = resultados.find(({ status }) => status === 201).body;
  assert.equal(creada.autorId, ids.estudiante);
  assert.equal(creada.comentario, 'Buen repaso.');
  const cierre = await CierreSesion.findByPk(codigo);
  assert.equal(Date.parse(creada.editableHasta) - cierre.cerradoEn.getTime(), 7 * 86_400_000);
});

test('el listado personal filtra por curso y protege la edición y eliminación', async () => {
  const creada = await calificar(await sesion('editable', { codigoCurso: otroCurso }));
  const ruta = `${privadas}/${creada.body.id}`;
  const listado = `${privadas}/mis-calificaciones?curso=${otroCurso}`;
  const personal = await pedir(listado, { usuario: ids.estudiante });
  assert.deepEqual(personal.body.map(({ id }) => id), [creada.body.id]);
  assert.equal(personal.body[0].sesion.tutor.id, ids.tutorResenas);
  assert.deepEqual((await pedir(listado, { usuario: ids.otro })).body, []);
  for (const method of ['PATCH', 'DELETE']) {
    const body = method === 'PATCH' ? { puntaje: 3 } : undefined;
    assert.equal((await pedir(ruta, { method, usuario: ids.otro, body })).status, 404);
  }
  const actualizada = await pedir(ruta, {
    method: 'PATCH', usuario: ids.estudiante, body: { puntaje: 3, comentario: '' },
  });
  assert.equal(actualizada.body.puntaje, 3);
  assert.deepEqual(actualizada.body.aspectos, aspectos);
  assert.equal((await pedir(ruta, { method: 'DELETE', usuario: ids.estudiante })).status, 204);
  assert.deepEqual((await pedir(listado, { usuario: ids.estudiante })).body, []);

  const vencida = await Valoracion.create({
    sesionCodigo: await sesion('plazo-vencido', { dias: 8, tutor: ids.tutorD }),
    autorId: ids.estudiante, puntaje: 5, aspectos, editableHasta: new Date(Date.now() - 86_400_000),
  });
  const rutaVencida = `${privadas}/${vencida.id}`;
  assert.equal((await pedir(rutaVencida, {
    method: 'PATCH', usuario: ids.estudiante, body: { puntaje: 1 },
  })).status, 409);
  assert.equal((await pedir(rutaVencida, { method: 'DELETE', usuario: ids.estudiante })).status, 409);
});

test('las reseñas públicas filtran el listado y conservan sus estadísticas globales', async () => {
  await calificar(await sesion('resena'), { puntaje: 2 });
  const ruta = `${publicar}/${ids.tutorResenas}/resenas`;
  const filtradas = await pedir(`${ruta}?puntaje=2`);
  assert.equal(filtradas.status, 200);
  assert.equal(filtradas.body.totalResenas, 2);
  assert.equal(filtradas.body.promedio, 3.5);
  assert.deepEqual(filtradas.body.distribucion, { 1: 0, 2: 1, 3: 0, 4: 0, 5: 1 });
  assert.deepEqual(filtradas.body.aspectos, aspectos);
  assert.equal(filtradas.body.resenas.length, 1);
  assert.equal(filtradas.body.resenas[0].puntaje, 2);
  assert.equal(filtradas.body.resenas[0].sesion.curso.codigo, curso);
  assert.deepEqual(filtradas.body.resenas[0].autor, { nombres: 'estudiante', apellidos: 'HU6' });
  assert.equal(Object.hasOwn(filtradas.body.resenas[0], 'autorId'), false);

  // Verifica sincronización de promedio y totalResenas en PerfilTutor (HU-3)
  const fichaPublica = await pedir(`/api/tutores/${ids.tutorResenas}`);
  assert.equal(fichaPublica.status, 200);
  assert.equal(fichaPublica.body.perfilTutor.promedio, 3.5);
  assert.equal(fichaPublica.body.perfilTutor.totalResenas, 2);
  assert.equal((await pedir(`${ruta}?puntaje=0`)).status, 400);
  assert.equal((await pedir(`${publicar}/${ids.tutorB}/resenas`)).body.totalResenas, 0);
  assert.equal((await pedir(`${publicar}/${ids.tutorD}/resenas`)).status, 404);
});

test('el ranking filtra por oferta y carrera, con cinco valoraciones y promedio general', async () => {
  for (const [tutor, cantidad, puntaje, codigoCurso] of [
    [ids.tutorA, 5, 4, curso], [ids.tutorB, 5, 5, curso],
    [ids.tutorC, 4, 5, curso], [ids.tutorC, 1, 5, otroCurso],
    [ids.tutorD, 5, 5, curso], [ids.tutorE, 4, 5, curso],
  ]) {
    for (let i = 0; i < cantidad; i++) {
      const codigo = await sesion(`ranking-${tutor}-${codigoCurso === curso ? 'A' : 'B'}-${i}`, { tutor, codigoCurso });
      assert.equal((await calificar(codigo, { puntaje })).status, 201);
    }
  }
  const ruta = `${privadas}/ranking?curso=${curso}`;
  const comoEstudiante = { usuario: ids.estudiante };
  assert.equal((await pedir(ruta)).status, 401);
  const ranking = await pedir(ruta, comoEstudiante);
  assert.equal(ranking.status, 200);
  assert.deepEqual(ranking.body.map(({ posicion, tutorId, promedio, totalResenas }) => (
    [posicion, tutorId, promedio, totalResenas]
  )), [[1, ids.tutorB, 5, 5], [2, ids.tutorC, 5, 5], [3, ids.tutorA, 4, 5]]);
  assert.equal(ranking.body[0].cursos.length, 2);
  assert.deepEqual((await pedir(`${ruta}&carrera=Sistemas`, comoEstudiante)).body.map(({ tutorId }) => tutorId),
    [ids.tutorC, ids.tutorA]);
  assert.deepEqual((await pedir(`${privadas}/ranking?curso=${otroCurso}`, comoEstudiante)).body, []);
  assert.equal((await pedir(`${privadas}/ranking`, comoEstudiante)).status, 400);
});

test('el tutor consulta sus reseñas incluso si ocultó su perfil del directorio', async () => {
  const ruta = `${privadas}/resenas-recibidas`;
  const codigo = await sesion('resena-perfil-oculto', { tutor: ids.tutorD });
  assert.equal((await calificar(codigo, { comentario: 'Reseña del perfil oculto' })).status, 201);
  assert.equal((await pedir(ruta)).status, 401);
  assert.equal((await pedir(ruta, { usuario: ids.estudiante })).status, 403);
  const recibidas = await pedir(`${ruta}?tutorId=${ids.tutorB}`, { usuario: ids.tutorD });
  assert.equal(recibidas.status, 200);
  assert.equal(recibidas.body.tutor.tutorId, ids.tutorD);
  assert.ok(recibidas.body.resenas.some(resena => resena.comentario === 'Reseña del perfil oculto'));
  assert.equal((await pedir(`${publicar}/${ids.tutorD}/resenas`)).status, 404);
});

test('el promedio del directorio incluye dos reseñas enviadas simultáneamente', async () => {
  const tutor = ids.tutorConcurrente;
  await CursoTutor.create({ tutorId: tutor, codigo: otroCurso, nombre: 'Curso de prueba' });
  const primera = await sesion('concurrente-primera', { tutor, codigoCurso: otroCurso });
  const segunda = await sesion('concurrente-segunda', { tutor, codigoCurso: otroCurso });
  const creadas = await Promise.all([calificar(primera, { puntaje: 5 }), calificar(segunda, { puntaje: 2 })]);
  assert.deepEqual(creadas.map(({ status }) => status), [201, 201]);

  const perfil = await pedir(`/api/tutores/${tutor}`);
  const resenas = await pedir(`${publicar}/${tutor}/resenas`);
  const directorio = await pedir(`/api/tutores?curso=${otroCurso}`);
  const tarjeta = directorio.body.items.find(item => item.id === tutor);
  assert.deepEqual(
    [perfil.body.perfilTutor, tarjeta.perfilTutor, resenas.body].map(({ promedio, totalResenas }) => [promedio, totalResenas]),
    [[3.5, 2], [3.5, 2], [3.5, 2]],
  );
});
