import test from 'node:test';
import assert from 'node:assert/strict';
import { crearServicioSesiones } from '../services/sesiones.service.js';
import { ErrorNegocio } from '../services/errorNegocio.js';
import { generarCodigo, huboCruce, rolEn } from '../services/reglasSesion.js';

// «Hoy» de las pruebas: sábado 12/09/2026, 12:00 en Lima.
const AHORA = new Date('2026-09-12T12:00:00-05:00');

const personas = {
  'u-003': { id: 'u-003', nombres: 'Sebastián', apellidos: 'Rojas Mendoza', estado: 'activo' },
  'u-001': { id: 'u-001', nombres: 'Ariana', apellidos: 'Flores Bustamante', estado: 'activo' },
  'u-004': { id: 'u-004', nombres: 'Valeria', apellidos: 'Ccahuana Rivas', estado: 'suspendido' },
  'u-101': { id: 'u-101', nombres: 'Joaquín', apellidos: 'Medina Talledo', estado: 'activo' },
  'u-102': { id: 'u-102', nombres: 'Antonella', apellidos: 'Vargas Ludeña', estado: 'activo' },
};

const perfiles = {
 'u-003': {
  activo: true,
  modalidad: 'remota',
  cursos: [{ codigo: 'MA101', nombre: 'Cálculo I' }, { codigo: 'FI202', nombre: 'Física II' }],
  disponibilidad: [
   { tipo: 'recurrente', dia: 'lunes', horaInicio: '15:00', horaFin: '18:00', estado: 'libre' },
   { tipo: 'recurrente', dia: 'martes', horaInicio: '15:00', horaFin: '19:00', estado: 'libre' },
   { tipo: 'recurrente', dia: 'miercoles', horaInicio: '15:00', horaFin: '18:00', estado: 'libre' },
   { tipo: 'excepcion', fecha: '2026-09-23', horaInicio: '16:00', horaFin: '17:00', estado: 'no-disponible' },
  ],
 },
 'u-001': {
  activo: true,
  modalidad: 'ambas',
  cursos: [{ codigo: 'SI401', nombre: 'Programación Web' }],
  disponibilidad: [
   { tipo: 'recurrente', dia: 'lunes', horaInicio: '16:00', horaFin: '17:00', estado: 'libre' },
   { tipo: 'recurrente', dia: 'miercoles', horaInicio: '10:00', horaFin: '17:00', estado: 'libre' },
  ],
 },
 'u-004': {
  activo: true,
  modalidad: 'remota',
  cursos: [{ codigo: 'CO105', nombre: 'Contabilidad General' }],
  disponibilidad: [
   { tipo: 'recurrente', dia: 'miercoles', horaInicio: '16:00', horaFin: '17:00', estado: 'libre' },
  ],
 },
};

const resumen = (id) => ({ id, nombreCompleto: `${personas[id].nombres} ${personas[id].apellidos}` });

function sesionBase(codigo, extra) {
  return {
    codigo,
    tutorId: 'u-003',
    estudianteId: 'u-101',
    curso: { codigo: 'MA101', nombre: 'Cálculo I' },
    tema: 'Ejercicios de integrales por partes',
    fecha: '2026-09-14',
    horaInicio: '16:00',
    horaFin: '17:00',
    modalidad: 'remota',
    enlaceSesion: null,
    estado: 'pendiente',
    motivoRechazo: null,
    horarioAlternativo: null,
    canceladaPor: null,
    trazabilidad: [],
    ...extra,
  };
}

/** Repositorio en memoria con la misma interfaz que repositories/sesiones.repository.js */
function crearRepositorioFalso(sesionesIniciales) {
  const sesiones = structuredClone(sesionesIniciales);
  const conPersonas = (s) => ({ ...structuredClone(s), tutor: resumen(s.tutorId), estudiante: resumen(s.estudianteId) });
  const repo = {
    sesiones,
    transacciones: 0,
    async transaccion(fn) {
      repo.transacciones += 1;
      return fn({ falsa: true });
    },
    async buscarUsuario(id) {
      return personas[id] ?? null;
    },
    async buscarPerfilTutor(id) {
      return perfiles[id] ?? null;
    },
    async buscarPorCodigo(codigo) {
      const s = sesiones.find((x) => x.codigo === codigo);
      return s ? conPersonas(s) : null;
    },
    async sesionesDeUsuariosEnFecha(ids, fecha) {
      return sesiones
        .filter((s) => s.fecha === fecha && ['programada', 'pendiente', 'horario-propuesto'].includes(s.estado) && (ids.includes(s.tutorId) || ids.includes(s.estudianteId)))
        .map(conPersonas);
    },
    async listar({ usuarioId, rol, estado, desde, hasta }) {
      return sesiones
        .filter((s) => (rol === 'tutor' ? s.tutorId === usuarioId : rol === 'estudiante' ? s.estudianteId === usuarioId : rolEn(s, usuarioId)))
        .filter((s) => (!estado || s.estado === estado) && (!desde || s.fecha >= desde) && (!hasta || s.fecha <= hasta))
        .map(conPersonas);
    },
    async crear(datos, ev, anio) {
      const numero = sesiones.reduce((max, s) => Math.max(max, Number(s.codigo.split('-')[2])), 0) + 1;
      const nueva = sesionBase(generarCodigo(numero, anio), { ...datos, trazabilidad: [ev] });
      sesiones.push(nueva);
      return conPersonas(nueva);
    },
    async actualizar(codigo, cambios, eventos) {
      const s = sesiones.find((x) => x.codigo === codigo);
      Object.assign(s, cambios);
      s.trazabilidad.push(...eventos);
      return conPersonas(s);
    },
    async bloquesOcupados(tutorId, desde, hasta) {
      return sesiones
        .filter((s) => s.tutorId === tutorId && s.estado === 'programada' && s.fecha >= desde && s.fecha <= hasta)
        .map(({ fecha, horaInicio, horaFin }) => ({ fecha, horaInicio, horaFin }));
    },
  };
  return repo;
}

const datosFijos = () => [
  sesionBase('TU-2026-0184', { estado: 'programada', enlaceSesion: 'meet.ulima.edu.pe/tu-0184' }),
  sesionBase('TU-2026-0205', { estudianteId: 'u-102', fecha: '2026-09-16', horaInicio: '09:00', horaFin: '10:00', tutorId: 'u-003' }),
  sesionBase('TU-2026-0207', { estudianteId: 'u-101', tutorId: 'u-003' }), // mismo bloque que la 0184
  sesionBase('TU-2026-0212', { estudianteId: 'u-102', fecha: '2026-09-12', horaInicio: '18:00', horaFin: '19:00', estado: 'programada' }),
  sesionBase('TU-2026-0198', { tutorId: 'u-001', modalidad: 'presencial', fecha: '2026-09-16', horaInicio: '10:00', horaFin: '11:00' }),
];

function preparar(sesiones = datosFijos()) {
  const repo = crearRepositorioFalso(sesiones);
  return { repo, servicio: crearServicioSesiones(repo, { ahora: () => AHORA }) };
}

const JOAQUIN = personas['u-101'];
const SEBASTIAN = personas['u-003'];
const ANTONELLA = personas['u-102'];
const ARIANA = personas['u-001'];

const solicitudValida = () => ({
  tutorId: 'u-003',
  curso: { codigo: 'MA101' },
  tema: 'Series y sucesiones',
  modalidad: 'remota',
  fecha: '2026-09-16',
  horaInicio: '16:00',
  horaFin: '17:00',
});

/** Comprueba un error 422 que traiga mensaje en cada uno de los campos indicados. */
const conCampos = (...campos) => (error) =>
  error.statusCode === 422 && campos.every((campo) => Boolean(error.detalles.campos[campo]));

async function falla(promesa, statusCode, codigo) {
  await assert.rejects(promesa, (error) => {
    assert.ok(error instanceof ErrorNegocio, `se esperaba ErrorNegocio y llegó: ${error}`);
    assert.equal(error.statusCode, statusCode, `${error.codigo}: ${error.message}`);
    assert.equal(error.codigo, codigo);
    assert.equal(error.detalles.codigo, codigo);
    return true;
  });
}

test('solicitar: crea una solicitud pendiente con trazabilidad', async () => {
  const { servicio } = preparar();
  const sesion = await servicio.solicitar(JOAQUIN, { ...solicitudValida(), tema: '  Series y sucesiones  ' });
  assert.equal(sesion.codigo, 'TU-2026-0213');
  assert.equal(sesion.estado, 'pendiente');
  assert.equal(sesion.tema, 'Series y sucesiones');
  assert.equal(sesion.cursoNombre, 'Cálculo I'); // el nombre sale de la base, no del cliente
  assert.equal(sesion.estudianteId, 'u-101');
  assert.deepEqual(sesion.trazabilidad.map((e) => [e.evento, e.actor]), [['Solicitud enviada', 'Joaquín Medina']]);
});

test('solicitar: validaciones por campo (422)', async () => {
  const { servicio } = preparar();
  await assert.rejects(
    servicio.solicitar(JOAQUIN, { tutorId: '', curso: null, tema: 'x', modalidad: '', fecha: 'mañana', horaInicio: '1', horaFin: '2' }),
    (error) => {
      assert.equal(error.statusCode, 422);
      assert.equal(error.codigo, 'VALIDACION');
      for (const campo of ['tutorId', 'curso', 'tema', 'modalidad', 'fecha', 'horaInicio']) assert.ok(error.detalles.campos[campo], campo);
      return true;
    }
  );
  await falla(servicio.solicitar(JOAQUIN, { ...solicitudValida(), fecha: '2026-09-10' }), 422, 'VALIDACION'); // pasado
  await falla(servicio.solicitar(JOAQUIN, { ...solicitudValida(), fecha: '2026-09-20' }), 422, 'VALIDACION'); // domingo
  await falla(servicio.solicitar(personas['u-003'], solicitudValida()), 422, 'VALIDACION'); // consigo mismo
});

test('solicitar: reglas que dependen del tutor', async () => {
  const { servicio } = preparar();
  await falla(servicio.solicitar(JOAQUIN, { ...solicitudValida(), tutorId: 'u-999' }), 404, 'NO_ENCONTRADA');
  await falla(servicio.solicitar(JOAQUIN, { ...solicitudValida(), tutorId: 'u-004', curso: { codigo: 'CO105' } }), 409, 'TUTOR_NO_DISPONIBLE');
  await assert.rejects(servicio.solicitar(JOAQUIN, { ...solicitudValida(), curso: { codigo: 'QU102' } }), conCampos('curso'));
  await assert.rejects(servicio.solicitar(JOAQUIN, { ...solicitudValida(), modalidad: 'presencial' }), (e) => e.statusCode === 422 && /solo atiende de forma remota/.test(e.detalles.campos.modalidad));
});

test('solicitar: solapamiento con otra sesión propia o con el tutor (409)', async () => {
  const { servicio } = preparar();
  // Joaquín ya tiene la 0184 (programada) el lunes 14 a las 16:00
  await assert.rejects(
    servicio.solicitar(JOAQUIN, { ...solicitudValida(), tutorId: 'u-001', curso: { codigo: 'SI401' }, modalidad: 'presencial', fecha: '2026-09-14' }),
    (e) => {
      assert.equal(e.statusCode, 409);
      assert.equal(e.codigo, 'SOLAPAMIENTO_ESTUDIANTE');
      assert.equal(e.message, 'Ya tienes una sesión programada el lunes 14/09/2026 de 16:00 a 17:00 con Sebastián Rojas Mendoza (MA101). Elige otro bloque o cancela la sesión anterior.');
      return true;
    }
  );
  // Antonella pide el bloque que ya tiene ocupado el tutor
  await falla(servicio.solicitar(ANTONELLA, { ...solicitudValida(), fecha: '2026-09-14' }), 409, 'SOLAPAMIENTO_TUTOR');
  // una solicitud pendiente propia también cuenta
  await servicio.solicitar(JOAQUIN, solicitudValida());
  await falla(servicio.solicitar(JOAQUIN, { ...solicitudValida(), tutorId: 'u-001', curso: { codigo: 'SI401' }, modalidad: 'presencial' }), 409, 'SOLAPAMIENTO_ESTUDIANTE');
});

test('aceptar: solo el tutor, solo pendientes, y genera el enlace de las remotas', async () => {
  const { servicio } = preparar();
  await falla(servicio.aceptar(JOAQUIN, 'TU-2026-0205'), 403, 'SIN_PERMISO');
  await falla(servicio.aceptar(ARIANA, 'TU-2026-0205'), 403, 'SIN_PERMISO');
  await falla(servicio.aceptar(SEBASTIAN, 'TU-2026-9999'), 404, 'NO_ENCONTRADA');
  await falla(servicio.aceptar(SEBASTIAN, "no-es-un-codigo'; --"), 404, 'NO_ENCONTRADA');
  await falla(servicio.aceptar(SEBASTIAN, 'TU-2026-0184'), 409, 'TRANSICION_INVALIDA');

  const aceptada = await servicio.aceptar(SEBASTIAN, 'TU-2026-0205');
  assert.equal(aceptada.estado, 'programada');
  assert.equal(aceptada.enlaceSesion, 'meet.ulima.edu.pe/tu-0205');
  assert.deepEqual(aceptada.trazabilidad.map((e) => [e.evento, e.actor]), [['Solicitud aceptada', 'Sebastián Rojas'], ['Sesión programada', 'sistema']]);
  await falla(servicio.aceptar(SEBASTIAN, 'TU-2026-0205'), 409, 'TRANSICION_INVALIDA');
});

test('aceptar: no acepta una solicitud que choca con otra sesión programada', async () => {
  const { servicio } = preparar();
  // la 0207 pide el mismo bloque que la 0184 ya programada
  await assert.rejects(servicio.aceptar(SEBASTIAN, 'TU-2026-0207'), (e) => {
    assert.equal(e.statusCode, 409);
    assert.match(e.codigo, /^SOLAPAMIENTO_/);
    return true;
  });
});

test('aceptar: un bloque que ya pasó no se acepta', async () => {
  const { servicio } = preparar([sesionBase('TU-2026-0001', { fecha: '2026-09-10' })]);
  await falla(servicio.aceptar(SEBASTIAN, 'TU-2026-0001'), 409, 'BLOQUE_VENCIDO');
});

test('rechazar: exige motivo y deja el motivo en la sesión y la trazabilidad', async () => {
  const { servicio } = preparar();
  await falla(servicio.rechazar(JOAQUIN, 'TU-2026-0205', 'Ese día no puedo atender.'), 403, 'SIN_PERMISO');
  await assert.rejects(servicio.rechazar(SEBASTIAN, 'TU-2026-0205', 'no'), conCampos('motivo'));
  await assert.rejects(servicio.rechazar(SEBASTIAN, 'TU-2026-0205'), (e) => e.statusCode === 422);
  const rechazada = await servicio.rechazar(SEBASTIAN, 'TU-2026-0205', '  Ese día tengo examen parcial.  ');
  assert.equal(rechazada.estado, 'rechazada');
  assert.equal(rechazada.motivoRechazo, 'Ese día tengo examen parcial.');
  assert.equal(rechazada.trazabilidad.at(-1).detalle, 'Ese día tengo examen parcial.');
  await falla(servicio.rechazar(SEBASTIAN, 'TU-2026-0205', 'Otro motivo cualquiera.'), 409, 'TRANSICION_INVALIDA');
});

test('proponer horario: el tutor propone y el estudiante lo acepta', async () => {
  const { servicio } = preparar();
  await falla(servicio.proponerHorario(ANTONELLA, 'TU-2026-0207', { fecha: '2026-09-15', horaInicio: '16:00' }), 403, 'SIN_PERMISO');
  await falla(servicio.proponerHorario(ARIANA, 'TU-2026-0207', { fecha: '2026-09-15', horaInicio: '16:00' }), 403, 'SIN_PERMISO');
  // el estudiante no puede proponer sobre una solicitud pendiente
  await falla(servicio.proponerHorario(JOAQUIN, 'TU-2026-0207', { fecha: '2026-09-15', horaInicio: '16:00' }), 409, 'TRANSICION_INVALIDA');
  await assert.rejects(servicio.proponerHorario(SEBASTIAN, 'TU-2026-0207', { fecha: '2026-09-15' }), (e) => e.statusCode === 422);
  await assert.rejects(servicio.proponerHorario(SEBASTIAN, 'TU-2026-0207', { fecha: '2026-09-14', horaInicio: '16:00', horaFin: '17:00' }), (e) => e.statusCode === 422 && /distinto/.test(e.detalles.campos.horaInicio));
  await falla(servicio.proponerHorario(SEBASTIAN, 'TU-2026-0207', { fecha: '2026-09-14', horaInicio: '16:00', horaFin: '17:00' }), 422, 'VALIDACION');

  const propuesta = await servicio.proponerHorario(SEBASTIAN, 'TU-2026-0207', { fecha: '2026-09-15', horaInicio: '16:00' }, '¿Te sirve el martes?');
  assert.equal(propuesta.estado, 'horario-propuesto');
  assert.deepEqual(propuesta.horarioAlternativo, {
    fecha: '2026-09-15', horaInicio: '16:00', horaFin: '17:00', propuestoPor: 'tutor', estadoPrevio: 'pendiente', mensaje: '¿Te sirve el martes?',
  });
  assert.equal(propuesta.trazabilidad.at(-1).detalle, 'Propone martes 15/09/2026, 16:00 a 17:00');

  await falla(servicio.aceptarPropuesta(SEBASTIAN, 'TU-2026-0207'), 403, 'SIN_PERMISO'); // no responde su propia propuesta
  await falla(servicio.aceptarPropuesta(ANTONELLA, 'TU-2026-0207'), 403, 'SIN_PERMISO');
  const aceptada = await servicio.aceptarPropuesta(JOAQUIN, 'TU-2026-0207');
  assert.equal(aceptada.estado, 'programada');
  assert.equal(aceptada.fecha, '2026-09-15');
  assert.equal(aceptada.horarioAlternativo, null);
  assert.equal(aceptada.enlaceSesion, 'meet.ulima.edu.pe/tu-0207');
});

test('proponer horario: el nuevo bloque tampoco puede chocar con otra sesión', async () => {
  const { servicio } = preparar();
  // el lunes 14 a las 16:00 el tutor ya tiene la 0184; la 0205 intenta moverse allí
  await falla(servicio.proponerHorario(SEBASTIAN, 'TU-2026-0205', { fecha: '2026-09-14', horaInicio: '16:00' }), 409, 'SOLAPAMIENTO_TUTOR');
});

test('rechazar una propuesta: la solicitud se cancela; la sesión programada conserva su horario', async () => {
  const { servicio } = preparar();
  await servicio.proponerHorario(SEBASTIAN, 'TU-2026-0207', { fecha: '2026-09-15', horaInicio: '16:00' });
  const cancelada = await servicio.rechazarPropuesta(JOAQUIN, 'TU-2026-0207');
  assert.equal(cancelada.estado, 'cancelada');
  assert.equal(cancelada.canceladaPor, 'estudiante');

  // reprogramación de una sesión programada: la propone el estudiante, la responde el tutor
  const reprogramada = await servicio.proponerHorario(JOAQUIN, 'TU-2026-0184', { fecha: '2026-09-22', horaInicio: '16:00' });
  assert.equal(reprogramada.horarioAlternativo.propuestoPor, 'estudiante');
  assert.equal(reprogramada.horarioAlternativo.estadoPrevio, 'programada');
  await falla(servicio.aceptarPropuesta(JOAQUIN, 'TU-2026-0184'), 403, 'SIN_PERMISO');
  const igual = await servicio.rechazarPropuesta(SEBASTIAN, 'TU-2026-0184');
  assert.equal(igual.estado, 'programada');
  assert.equal(igual.fecha, '2026-09-14');
  assert.equal(igual.horarioAlternativo, null);
});

test('reprogramar y cancelar respetan la ventana de 12 horas', async () => {
  const { servicio } = preparar();
  // la 0212 empieza hoy a las 18:00 y son las 12:00
  await falla(servicio.cancelar(SEBASTIAN, 'TU-2026-0212'), 422, 'FUERA_DE_VENTANA');
  await falla(servicio.cancelar(ANTONELLA, 'TU-2026-0212'), 422, 'FUERA_DE_VENTANA');
  await falla(servicio.proponerHorario(SEBASTIAN, 'TU-2026-0212', { fecha: '2026-09-22', horaInicio: '18:00' }), 422, 'FUERA_DE_VENTANA');
});

test('cancelar: permisos, estados y quién canceló', async () => {
  const { servicio } = preparar();
  await falla(servicio.cancelar(ANTONELLA, 'TU-2026-0184'), 403, 'SIN_PERMISO');
  // el tutor no cancela una solicitud pendiente: debe responderla
  await falla(servicio.cancelar(SEBASTIAN, 'TU-2026-0205'), 409, 'TRANSICION_INVALIDA');
  // el estudiante sí cancela su solicitud pendiente
  const solicitud = await servicio.cancelar(JOAQUIN, 'TU-2026-0207');
  assert.equal(solicitud.estado, 'cancelada');
  assert.equal(solicitud.canceladaPor, 'estudiante');
  // cancelar una sesión programada con tiempo
  const programada = await servicio.cancelar(SEBASTIAN, 'TU-2026-0184');
  assert.equal(programada.estado, 'cancelada');
  assert.equal(programada.canceladaPor, 'tutor');
  assert.equal(programada.trazabilidad.at(-1).detalle, 'Cancelada por el tutor');
  await falla(servicio.cancelar(SEBASTIAN, 'TU-2026-0184'), 409, 'TRANSICION_INVALIDA');
  // y el bloque queda libre para otra persona
  const nueva = await servicio.solicitar(ANTONELLA, { ...solicitudValida(), fecha: '2026-09-14' });
  assert.equal(nueva.estado, 'pendiente');
});

test('listar y obtener: cada persona ve solo lo suyo', async () => {
  const { servicio } = preparar();
  const deJoaquin = await servicio.listar(JOAQUIN);
  assert.deepEqual(deJoaquin.map((s) => s.codigo).sort(), ['TU-2026-0184', 'TU-2026-0198', 'TU-2026-0207']);
  assert.equal((await servicio.listar(SEBASTIAN, { rol: 'tutor' })).length, 4);
  assert.equal((await servicio.listar(SEBASTIAN, { rol: 'estudiante' })).length, 0);
  assert.equal((await servicio.listar(SEBASTIAN, { rol: 'tutor', estado: 'programada' })).length, 2);
  assert.equal((await servicio.listar(SEBASTIAN, { rol: 'tutor', desde: '2026-09-15', hasta: '2026-09-20' })).length, 1);

  await assert.rejects(servicio.listar(JOAQUIN, { rol: 'admin', estado: 'raro', desde: 'x' }), conCampos('rol', 'estado', 'desde'));
  await assert.rejects(servicio.listar(JOAQUIN, { desde: '2026-09-20', hasta: '2026-09-01' }), (e) => e.statusCode === 422);

  assert.equal((await servicio.obtener(JOAQUIN, 'TU-2026-0184')).codigo, 'TU-2026-0184');
  assert.equal((await servicio.obtener(SEBASTIAN, 'TU-2026-0184')).codigo, 'TU-2026-0184');
  await falla(servicio.obtener(ANTONELLA, 'TU-2026-0184'), 403, 'SIN_PERMISO');
  await falla(servicio.obtener(JOAQUIN, 'TU-2026-4444'), 404, 'NO_ENCONTRADA');
});

test('bloques ocupados: público, sin datos personales y con rango controlado', async () => {
  const { servicio } = preparar();
  const ocupados = await servicio.bloquesOcupados('u-003', '2026-09-12', '2026-09-19');
  assert.deepEqual(ocupados, [
    { fecha: '2026-09-14', horaInicio: '16:00', horaFin: '17:00' },
    { fecha: '2026-09-12', horaInicio: '18:00', horaFin: '19:00' },
  ]);
  for (const bloque of ocupados) assert.deepEqual(Object.keys(bloque).sort(), ['fecha', 'horaFin', 'horaInicio']);
  // sin fechas: hoy + 13 días
  assert.equal((await servicio.bloquesOcupados('u-003')).length, 2);
  await assert.rejects(servicio.bloquesOcupados('', '2026-09-12', '2026-09-19'), conCampos('tutorId'));
  await assert.rejects(servicio.bloquesOcupados('u-003', '2026-09-19', '2026-09-12'), (e) => e.statusCode === 422);
  await assert.rejects(servicio.bloquesOcupados('u-003', '2026-01-01', '2026-12-31'), (e) => e.statusCode === 422);
});

test('las escrituras corren dentro de una transacción', async () => {
  const { servicio, repo } = preparar();
  await servicio.listar(JOAQUIN);
  assert.equal(repo.transacciones, 0);
  await servicio.solicitar(JOAQUIN, solicitudValida());
  await servicio.aceptar(SEBASTIAN, 'TU-2026-0205');
  assert.equal(repo.transacciones, 2);
  assert.equal(huboCruce({ fecha: 'a', horaInicio: '08:00', horaFin: '09:00' }, { fecha: 'a', horaInicio: '08:30', horaFin: '09:30' }), true);
});

test('disponibilidad y horario-propuesto: valida bloques recurrentes, excepciones y evita doble reserva', async () => {
  const { servicio } = preparar();
  // Fuera de disponibilidad recurrente de Sebastián (jueves no tiene bloques)
  await falla(
    servicio.solicitar(JOAQUIN, { ...solicitudValida(), fecha: '2026-09-17', horaInicio: '16:00', horaFin: '17:00' }),
    422,
    'FUERA_DE_DISPONIBILIDAD'
  );
  // Excepción no-disponible (miércoles 23/09 16:00-17:00)
  await falla(
    servicio.solicitar(JOAQUIN, { ...solicitudValida(), fecha: '2026-09-23', horaInicio: '16:00', horaFin: '17:00' }),
    422,
    'FUERA_DE_DISPONIBILIDAD'
  );
  // Proponer horario fuera de disponibilidad también falla
  await falla(
    servicio.proponerHorario(SEBASTIAN, 'TU-2026-0207', { fecha: '2026-09-17', horaInicio: '16:00' }),
    422,
    'FUERA_DE_DISPONIBILIDAD'
  );
  // Una sesión programada que pasa a horario-propuesto sigue reservando su bloque original
  await servicio.proponerHorario(JOAQUIN, 'TU-2026-0184', { fecha: '2026-09-22', horaInicio: '16:00' });
  await falla(
    servicio.solicitar(ANTONELLA, { ...solicitudValida(), fecha: '2026-09-14', horaInicio: '16:00', horaFin: '17:00' }),
    409,
    'SOLAPAMIENTO_TUTOR'
  );
});
