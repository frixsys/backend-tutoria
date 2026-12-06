import test from 'node:test';
import assert from 'node:assert/strict';
import {
    aFecha,
    buscarSolapamiento,
    enlaceParaSesion,
    esCodigoValido,
    esFechaValida,
    evaluarCancelacion,
    fechaHoraLima,
    fechaLima,
    formatearFechaLarga,
    generarCodigo,
    huboCruce,
    mensajeSolapamiento,
    nombreDia,
    sumarDias,
    validarBloque,
    validarMotivo,
    validarSolicitud,
} from '../services/reglasSesion.js';

// «Hoy» de las pruebas: sábado 12/09/2026, 12:00 en Lima.
const AHORA = new Date('2026-09-12T12:00:00-05:00');

const sesion = (extra = {}) => ({
    codigo: 'TU-2026-0001',
    tutorId: 'u-003',
    estudianteId: 'u-101',
    curso: { codigo: 'MA101', nombre: 'Cálculo I' },
    fecha: '2026-09-14',
    horaInicio: '16:00',
    horaFin: '17:00',
    estado: 'programada',
    tutor: { nombreCompleto: 'Sebastián Rojas Mendoza' },
    estudiante: { nombreCompleto: 'Joaquín Medina Talledo' },
    ...extra,
});

test('fechas: validación, día de la semana y formato', () => {
    assert.equal(esFechaValida('2026-09-14'), true);
    assert.equal(esFechaValida('2026-02-30'), false);
    assert.equal(esFechaValida('14/09/2026'), false);
    assert.equal(esFechaValida(undefined), false);
    assert.equal(nombreDia('2026-09-14'), 'lunes');
    assert.equal(nombreDia('2026-09-20'), 'domingo');
    assert.equal(formatearFechaLarga('2026-09-14'), 'lunes 14/09/2026');
    assert.equal(sumarDias('2026-09-30', 1), '2026-10-01');
});

test('fechaLima usa la fecha de Lima, no la del servidor', () => {
    // 02:00 UTC del día 13 todavía es 21:00 del día 12 en Lima
    assert.equal(fechaLima(new Date('2026-09-13T02:00:00Z')), '2026-09-12');
});

test('fechaHoraLima devuelve la hora de Lima sin zona horaria', () => {
    assert.equal(fechaHoraLima(new Date('2026-09-11T00:42:00Z')), '2026-09-10T19:42:00');
    assert.equal(fechaHoraLima(new Date('2026-09-11T05:00:00Z')), '2026-09-11T00:00:00');
});

test('códigos de sesión', () => {
    assert.equal(generarCodigo(184, '2026'), 'TU-2026-0184');
    assert.equal(generarCodigo(12345, '2026'), 'TU-2026-12345');
    assert.equal(esCodigoValido('TU-2026-0184'), true);
    assert.equal(esCodigoValido("TU-2026-0184'; DROP TABLE"), false);
    assert.equal(esCodigoValido(undefined), false);
    assert.equal(enlaceParaSesion('TU-2026-0184'), 'meet.ulima.edu.pe/tu-0184');
});

test('huboCruce: los bloques contiguos no se cruzan', () => {
    const base = { fecha: '2026-09-14', horaInicio: '16:00', horaFin: '17:00' };
    assert.equal(huboCruce(base, { ...base, horaInicio: '17:00', horaFin: '18:00' }), false);
    assert.equal(huboCruce(base, { ...base, horaInicio: '16:30', horaFin: '17:30' }), true);
    assert.equal(huboCruce(base, { ...base, fecha: '2026-09-15' }), false);
});

test('validarBloque: formato, orden, rango, domingo y pasado', () => {
    const ok = { fecha: '2026-09-14', horaInicio: '16:00', horaFin: '17:00' };
    assert.deepEqual(validarBloque(ok, AHORA), {});
    assert.ok(validarBloque({ ...ok, fecha: 'ayer' }, AHORA).fecha);
    assert.ok(validarBloque({ ...ok, horaInicio: '25:00' }, AHORA).horaInicio);
    assert.ok(validarBloque({ ...ok, horaFin: '15:00' }, AHORA).horaInicio);
    assert.ok(validarBloque({ ...ok, horaInicio: '06:00', horaFin: '07:00' }, AHORA).horaInicio);
    assert.match(validarBloque({ ...ok, fecha: '2026-09-20' }, AHORA).fecha, /lunes a sábado/);
    assert.match(validarBloque({ ...ok, fecha: '2026-09-12', horaInicio: '08:00', horaFin: '09:00' }, AHORA).fecha, /posterior/);
    assert.ok(validarBloque(undefined, AHORA).fecha);
});

test('validarSolicitud y validarMotivo', () => {
    const ok = { tutorId: 'u-003', curso: { codigo: 'MA101' }, tema: 'Integrales por partes', modalidad: 'remota' };
    assert.deepEqual(validarSolicitud(ok), {});
    const mal = validarSolicitud({ tutorId: '', curso: null, tema: 'corto', modalidad: 'chat' });
    assert.deepEqual(Object.keys(mal).sort(), ['curso', 'modalidad', 'tema', 'tutorId']);
    assert.ok(validarSolicitud({ ...ok, tema: 'x'.repeat(201) }).tema);
    assert.deepEqual(validarMotivo('Ese día tengo examen parcial.'), {});
    assert.ok(validarMotivo('no').motivo);
    assert.ok(validarMotivo(undefined).motivo);
});

test('evaluarCancelacion: una programada se cancela hasta 12 h antes', () => {
    // la sesión empieza el lunes 14/09 a las 16:00; faltan 52 h
    assert.equal(evaluarCancelacion(sesion(), AHORA).permitido, true);
    // 11 h 59 min antes: ya no
    const casiYa = new Date('2026-09-14T04:01:00-05:00');
    assert.equal(evaluarCancelacion(sesion(), casiYa).permitido, false);
    // exactamente 12 h antes: todavía sí
    assert.equal(evaluarCancelacion(sesion(), new Date('2026-09-14T04:00:00-05:00')).permitido, true);
    // una solicitud siempre se puede cancelar; una sesión cerrada, no
    assert.equal(evaluarCancelacion(sesion({ estado: 'pendiente' }), casiYa).permitido, true);
    assert.equal(evaluarCancelacion(sesion({ estado: 'realizada' }), AHORA).permitido, false);
});

test('buscarSolapamiento: revisa al estudiante y luego al tutor, en ambos roles', () => {
    const otras = [
        sesion({ codigo: 'A', estudianteId: 'u-101', tutorId: 'u-001' }),
        sesion({ codigo: 'B', estudianteId: 'u-102', tutorId: 'u-003' }),
    ];
    const bloque = { fecha: '2026-09-14', horaInicio: '16:00', horaFin: '17:00' };

    const delEstudiante = buscarSolapamiento(otras, bloque, { tutorId: 'u-003', estudianteId: 'u-101' });
    assert.equal(delEstudiante.tipo, 'estudiante');
    assert.equal(delEstudiante.sesion.codigo, 'A');

    const delTutor = buscarSolapamiento(otras, bloque, { tutorId: 'u-003', estudianteId: 'u-109' });
    assert.equal(delTutor.tipo, 'tutor');

    // una persona también ocupa su hora cuando es tutor en otra sesión
    const comoTutor = buscarSolapamiento(otras, bloque, { tutorId: 'u-100', estudianteId: 'u-001' });
    assert.equal(comoTutor.tipo, 'estudiante');

    assert.equal(buscarSolapamiento(otras, bloque, { tutorId: 'u-003', estudianteId: 'u-101', excluirCodigo: 'A' }).tipo, 'tutor');
    assert.equal(buscarSolapamiento(otras, bloque, { tutorId: 'u-100', estudianteId: 'u-109' }), null);

    // las solicitudes pendientes del estudiante solo cuentan si se pide
    const pendiente = [sesion({ codigo: 'P', estado: 'pendiente', tutorId: 'u-001' })];
    assert.equal(buscarSolapamiento(pendiente, bloque, { tutorId: 'u-003', estudianteId: 'u-101' }), null);
    assert.equal(
        buscarSolapamiento(pendiente, bloque, { tutorId: 'u-003', estudianteId: 'u-101', incluirPendientes: true }).tipo,
        'estudiante'
    );
});

test('mensajeSolapamiento redacta cada caso', () => {
    const s = sesion();
    const propio = mensajeSolapamiento({ tipo: 'estudiante', usuarioId: 'u-101', sesion: s }, 'estudiante', 'Elige otro bloque.');
    assert.equal(
        propio,
        'Ya tienes una sesión programada el lunes 14/09/2026 de 16:00 a 17:00 con Sebastián Rojas Mendoza (MA101). Elige otro bloque.'
    );
    assert.match(mensajeSolapamiento({ tipo: 'tutor', usuarioId: 'u-003', sesion: s }, 'estudiante', ''), /ya no está disponible/);
    assert.match(
        mensajeSolapamiento({ tipo: 'estudiante', usuarioId: 'u-101', sesion: s }, 'tutor', 'Rechaza.'),
        /^El estudiante ya tiene una sesión programada/
    );
    assert.equal(aFecha('2026-09-14', '16:00').toISOString(), '2026-09-14T21:00:00.000Z');
});
