import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import migrarEsquema from '../data/migrate-esquema.js';
import { BloqueDisponibilidad, CursoTutor, PerfilTutor, Sesion, Usuario, Valoracion, sequelize } from '../models/relaciones.js';

const prefijo = randomUUID().slice(0, 8);
const ids = {
  tutor: prefijo + '-tutor', estudiante: prefijo + '-estudiante',
  externo: prefijo + '-externo', otroTutor: prefijo + '-otro-tutor', bloqueado: prefijo + '-bloqueado',
};
const sesiones = [];
const lista = '/api/sesiones/hu5';
const formulario = {
  asistenciaEstudiante: true, asistenciaTutor: true,
  duracionRealMin: 60, notas: 'Repasamos integrales.', temasPendientes: 'Sustitución',
};
const enlace = { titulo: 'Ejercicios', url: 'https://example.org/guia', descripcion: 'Para practicar' };
const detalle = codigo => '/api/sesiones/' + codigo + '/hu5';
let servidor;
let base;

async function pedir(ruta, { usuario, method = 'GET', body, autorizacion } = {}) {
  const headers = {};
  if (usuario) headers.Authorization = 'Bearer ' + jwt.sign({}, process.env.JWT_SECRET, { subject: usuario, expiresIn: '5m' });
  if (autorizacion) headers.Authorization = autorizacion;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const respuesta = await fetch(base + ruta, { method, headers, body: JSON.stringify(body) });
  return { status: respuesta.status, body: await respuesta.json() };
}

async function crearSesion(caso, { estado = 'programada', minutos = -30, curso = 'MA101' } = {}) {
  const finLima = new Date(Date.now() + (minutos - 300) * 60_000).toISOString();
  const codigo = prefijo + '-' + caso;
  await Sesion.create({
    codigo, tutorId: ids.tutor, estudianteId: ids.estudiante, cursoCodigo: curso, cursoNombre: 'Curso de prueba',
    tema: 'Ejercicios de prueba', modalidad: 'remota',
    estado, fecha: finLima.slice(0, 10), horaInicio: '00:00', horaFin: finLima.slice(11, 16),
  });
  sesiones.push(codigo);
  return codigo;
}

const cerrar = (codigo, body = formulario, usuario = ids.tutor) => (
  pedir(detalle(codigo) + '/cierre', { method: 'POST', usuario, body })
);

before(async () => {
  process.env.JWT_SECRET = randomUUID();
  await migrarEsquema();
  await Usuario.bulkCreate(Object.entries(ids).map(([nombre, id]) => ({
    id, nombres: nombre, apellidos: 'Prueba', correo: id + '@example.test',
    rol: ['tutor', 'otroTutor'].includes(nombre) ? ['estudiante', 'tutor'] : ['estudiante'],
    estado: nombre === 'bloqueado' ? 'bloqueado' : 'activo',
  })));
  servidor = app.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  base = 'http://127.0.0.1:' + servidor.address().port;
});

after(async () => {
  try {
    if (!servidor) return;
    await new Promise((resolve, reject) => servidor.close(error => error ? reject(error) : resolve()));
    await Valoracion.destroy({ where: { sesionCodigo: sesiones } });
    await Sesion.destroy({ where: { codigo: sesiones } });
    await Usuario.destroy({ where: { id: Object.values(ids) } });
  } finally {
    await sequelize.close();
  }
});

test('protege el acceso por token, cuenta activa, rol y participante', async () => {
  const codigo = await crearSesion('permisos');
  assert.equal((await pedir(lista)).status, 401);
  assert.equal((await pedir(lista, { autorizacion: 'Bearer inválido' })).status, 401);
  assert.equal((await pedir(lista, { usuario: ids.bloqueado })).status, 403);
  assert.equal((await pedir(lista + '?rol=tutor', { usuario: ids.estudiante })).status, 403);
  assert.equal((await pedir(detalle(codigo), { usuario: ids.externo })).status, 404);
  assert.equal((await cerrar(codigo, formulario, ids.estudiante)).status, 403);
  assert.equal((await cerrar(codigo, formulario, ids.otroTutor)).status, 404);
});

test('el borrador es parcial, privado, y conserva el estado y las horas', async () => {
  const codigo = await crearSesion('borrador');
  const resultado = await pedir(detalle(codigo) + '/borrador', {
    method: 'PUT', usuario: ids.tutor, body: { notas: 'Apunte privado', asistenciaEstudiante: true },
  });
  assert.equal(resultado.status, 200);
  assert.equal(resultado.body.estado, 'programada');
  assert.equal(resultado.body.cierre.asistenciaTutor, null);
  const tutor = await pedir(detalle(codigo) + '?rol=tutor', { usuario: ids.tutor });
  assert.equal(tutor.body.cierre.notas, 'Apunte privado');
  const tutorAuto = await pedir(detalle(codigo), { usuario: ids.tutor });
  assert.equal(tutorAuto.status, 200);
  assert.equal(tutorAuto.body.cierre.notas, 'Apunte privado');
  const borradorAusencia = await pedir(detalle(codigo) + '/borrador', {
    method: 'PUT', usuario: ids.tutor, body: { asistenciaEstudiante: false, asistenciaTutor: true, duracionRealMin: 0 },
  });
  assert.equal(borradorAusencia.status, 200);
  assert.equal(borradorAusencia.body.cierre.duracionRealMin, 0);
  const estudiante = await pedir(detalle(codigo), { usuario: ids.estudiante });
  assert.equal(estudiante.body.cierre.notas, '');
  assert.equal(estudiante.body.cierre.asistenciaEstudiante, null);
  const resumen = await pedir(lista + '/resumen', { usuario: ids.tutor });
  assert.equal(resumen.body.minutos, 0);
});

test('un solo cierre concurrente actualiza agenda, notas, trazabilidad y elegibilidad de valoración', async () => {
  const codigo = await crearSesion('cerrar');
  const invalida = await cerrar(codigo, { ...formulario, duracionRealMin: 61, notas: '' });
  assert.equal(invalida.status, 400);
  assert.deepEqual(Object.keys(invalida.body.detalles).sort(), ['duracionRealMin', 'notas']);
  const resultados = await Promise.all([cerrar(codigo), cerrar(codigo)]);
  assert.deepEqual(resultados.map(resultado => resultado.status).sort(), [200, 409]);
  const { body } = await pedir(detalle(codigo), { usuario: ids.estudiante });
  assert.equal(body.estado, 'realizada');
  assert.equal(body.cierre.estadoFinal, 'realizada');
  assert.equal(body.cierre.notas, formulario.notas);
  assert.equal(body.cierre.temasPendientes, formulario.temasPendientes);
  assert.equal(body.cierre.duracionRealMin, 60);
  assert.equal(body.trazabilidad.length, 1);
  assert.equal(body.trazabilidad[0].actor, 'tutor Prueba');
  const calificacion = await pedir('/api/valoraciones', {
    method: 'POST', usuario: ids.estudiante,
    body: { sesionCodigo: codigo, puntaje: 5, aspectos: { claridad: 4, puntualidad: 5, dominio: 5 } },
  });
  assert.equal(calificacion.status, 201);
});

test('inasistencias cuentan como cierre, con cero horas y sin opción de calificar', async () => {
  const codigo = await crearSesion('ausencia', { curso: 'AU101' });
  const resultado = await cerrar(codigo, { asistenciaEstudiante: false, asistenciaTutor: true });
  assert.equal(resultado.body.estado, 'no-asistio');
  assert.equal(resultado.body.cierre.duracionRealMin, 0);
  const resumen = await pedir(lista + '/resumen?curso=AU101', { usuario: ids.tutor });
  assert.equal(resumen.body.minutos, 0);
  assert.equal(resumen.body.cierresPorMes[0].cantidad, 1);
  const calificacion = await pedir('/api/valoraciones', {
    method: 'POST', usuario: ids.estudiante,
    body: { sesionCodigo: codigo, puntaje: 5, aspectos: { claridad: 4, puntualidad: 5, dominio: 5 } },
  });
  assert.equal(calificacion.status, 409);
});

test('impide cierres de sesiones futuras, vencidas y canceladas', async () => {
  for (const [caso, opciones] of [
    ['futura', { minutos: 180 }], ['vencida', { minutos: -4321 }],
    ['cancelada', { estado: 'cancelada' }],
  ]) {
    assert.equal((await cerrar(await crearSesion(caso, opciones))).status, 409);
  }
});

test('da de alta, edita y elimina materiales propios y valida las URLs', async () => {
  const codigo = await crearSesion('material');
  const otro = await crearSesion('otro-material');
  const ruta = detalle(codigo) + '/materiales';
  const invalido = await pedir(ruta, {
    method: 'POST', usuario: ids.tutor, body: { ...enlace, url: 'ftp://example.org/guia' },
  });
  assert.equal(invalido.status, 400);
  assert.ok(invalido.body.detalles.url);
  const alta = await pedir(ruta, { method: 'POST', usuario: ids.tutor, body: enlace });
  assert.equal(alta.status, 201);
  const [{ id }] = alta.body.cierre.material;
  const estudiante = await pedir(detalle(codigo), { usuario: ids.estudiante });
  assert.equal(estudiante.body.cierre.material[0].id, id);
  assert.equal((await pedir(ruta + '/' + id, { method: 'DELETE', usuario: ids.estudiante })).status, 403);
  assert.equal((await pedir(detalle(otro) + '/materiales/' + id, { method: 'DELETE', usuario: ids.tutor })).status, 404);
  const edicion = await pedir(ruta + '/' + id, { method: 'PUT', usuario: ids.tutor, body: { ...enlace, titulo: 'Guía nueva' } });
  assert.equal(edicion.body.cierre.material[0].titulo, 'Guía nueva');
  assert.equal((await pedir(ruta + '/' + id, { method: 'PUT', usuario: ids.tutor })).status, 400);
  const baja = await pedir(ruta + '/' + id, { method: 'DELETE', usuario: ids.tutor });
  assert.deepEqual(baja.body.cierre.material, []);
  await Sesion.update({ estado: 'cancelada' }, { where: { codigo } });
  assert.equal((await pedir(ruta, { method: 'POST', usuario: ids.tutor, body: enlace })).status, 409);
});

test('filtra por curso, desenlace y periodo inclusivo, y agrupa horas por curso', async () => {
  const codigo = await crearSesion('filtros', { curso: 'FI101' });
  const finalizada = await cerrar(codigo);
  const fecha = finalizada.body.fecha;
  const filtros = '?curso=FI101&desde=' + fecha + '&hasta=' + fecha;
  const historial = await pedir(lista + filtros + '&estado=realizada', { usuario: ids.estudiante });
  assert.deepEqual(historial.body.map(sesion => sesion.codigo), [codigo]);
  const ajeno = await pedir(lista + filtros, { usuario: ids.externo });
  assert.deepEqual(ajeno.body, []);
  const resumen = await pedir(lista + '/resumen' + filtros, { usuario: ids.tutor });
  assert.equal(resumen.body.minutos, 60);
  assert.equal(resumen.body.porCurso[0].codigo, 'FI101');
  assert.equal((await pedir(lista + '?desde=2026-02-30', { usuario: ids.estudiante })).status, 400);
  assert.equal((await pedir(lista + '/resumen', { usuario: ids.estudiante })).status, 403);
});

test('el token del login de HU-1 permite consultar la cuenta y cerrar una sesión propia en HU-5', async () => {
  const codigo = await crearSesion('login-real');
  const correo = ids.tutor + '@aloe.ulima.edu.pe';
  const contrasena = 'Prueba-HU5-' + randomUUID();
  await Usuario.update({ correo, passwordHash: await bcrypt.hash(contrasena, 4) }, { where: { id: ids.tutor } });

  const login = await pedir('/api/auth/login', { method: 'POST', body: { correo, contrasena } });
  assert.equal(login.status, 200);
  assert.equal(login.body.rol, 'tutor');
  assert.equal(login.body.usuario.id, ids.tutor);
  assert.equal(typeof login.body.token, 'string');

  const autorizacion = 'Bearer ' + login.body.token;
  const cuenta = await pedir('/api/auth/me', { autorizacion });
  assert.equal(cuenta.status, 200);
  assert.equal(cuenta.body.id, ids.tutor);

  const respuesta = await pedir(detalle(codigo) + '/cierre', {
    method: 'POST', autorizacion, body: formulario,
  });
  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.body.estado, 'realizada');
  assert.equal(respuesta.body.cierre.notas, formulario.notas);
});

test('una solicitud aceptada en HU-4 se cierra en HU-5 y la agenda muestra el mismo cierre', async (t) => {
  const agenda = '/api/sesiones';
  const cursoCodigo = 'IN101';
  await PerfilTutor.create({ tutorId: ids.tutor, modalidad: 'remota' });
  await CursoTutor.create({ tutorId: ids.tutor, codigo: cursoCodigo, nombre: 'Curso de integración' });
  await BloqueDisponibilidad.create({
    tutorId: ids.tutor, tipo: 'recurrente', dia: 'lunes',
    horaInicio: '16:00', horaFin: '17:00', estado: 'libre',
  });
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2030-01-07T09:00:00-05:00') });

  const solicitud = await pedir(agenda, {
    method: 'POST', usuario: ids.estudiante, body: {
      tutorId: ids.tutor, curso: { codigo: cursoCodigo }, tema: 'Revisión de ejercicios de integrales',
      modalidad: 'remota', fecha: '2030-01-07', horaInicio: '16:00', horaFin: '17:00',
    },
  });
  assert.equal(solicitud.status, 201, JSON.stringify(solicitud.body));
  const { codigo } = solicitud.body;
  sesiones.push(codigo);
  assert.equal(solicitud.body.estado, 'pendiente');

  const aceptada = await pedir(agenda + '/' + codigo + '/aceptar', { method: 'POST', usuario: ids.tutor });
  assert.equal(aceptada.status, 200, JSON.stringify(aceptada.body));
  assert.equal(aceptada.body.estado, 'programada');
  assert.equal((await cerrar(codigo)).status, 409);
  t.mock.timers.setTime(Date.parse('2030-01-07T17:30:00-05:00'));

  const cerrada = await cerrar(codigo);
  assert.equal(cerrada.status, 200, JSON.stringify(cerrada.body));
  assert.equal(cerrada.body.codigo, codigo);
  assert.equal(cerrada.body.estado, 'realizada');
  assert.equal(cerrada.body.cierre.notas, formulario.notas);

  const agendaEstudiante = await pedir(agenda + '/' + codigo, { usuario: ids.estudiante });
  const eventos = [
    'Solicitud enviada', 'Solicitud aceptada', 'Sesión programada', 'Cierre registrado · Realizada',
  ];
  assert.equal(agendaEstudiante.status, 200);
  assert.equal(agendaEstudiante.body.codigo, codigo);
  assert.equal(agendaEstudiante.body.estado, 'realizada');
  assert.deepEqual(cerrada.body.tutor, agendaEstudiante.body.tutor);
  assert.deepEqual(cerrada.body.estudiante, agendaEstudiante.body.estudiante);
  assert.deepEqual(agendaEstudiante.body.trazabilidad.map(registro => registro.evento), eventos);
  assert.deepEqual(cerrada.body.trazabilidad.map(registro => registro.evento), eventos);

  const historial = await pedir(lista + '?curso=' + cursoCodigo + '&estado=realizada', { usuario: ids.estudiante });
  assert.deepEqual(historial.body.map(sesion => sesion.codigo), [codigo]);
  const resumen = await pedir(lista + '/resumen?curso=' + cursoCodigo, { usuario: ids.tutor });
  assert.equal(resumen.body.minutos, 60);
});
