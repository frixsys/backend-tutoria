import { Op, QueryTypes } from 'sequelize';
import sequelize from '../config/database.js';
import { CursoTutor, PerfilTutor, Sesion, TrazabilidadSesion, Usuario } from '../models/relaciones.js';
import { RepositoryBase } from './RepositoryBase.js';
import { fechaHoraLima, generarCodigo } from '../services/reglasSesion.js';

// Clave del bloqueo de PostgreSQL que serializa las escrituras de la agenda (ver `transaccion`).
const CLAVE_BLOQUEO_AGENDA = 4001;

const ATRIBUTOS_PERSONA = ['id', 'nombres', 'apellidos', 'carrera', 'ciclo'];

export const INCLUDE_PERSONAS = [
    {
        model: Usuario,
        as: 'tutor',
        attributes: ATRIBUTOS_PERSONA,
        include: [{ model: PerfilTutor, as: 'perfilTutor', attributes: ['promedio'], required: false }],
    },
    { model: Usuario, as: 'estudiante', attributes: ATRIBUTOS_PERSONA },
];

const INCLUDE_TRAZABILIDAD = { model: TrazabilidadSesion, as: 'trazabilidad', required: false };

const ORDEN_TRAZABILIDAD = [
    [{ model: TrazabilidadSesion, as: 'trazabilidad' }, 'fecha', 'ASC'],
    [{ model: TrazabilidadSesion, as: 'trazabilidad' }, 'id', 'ASC'],
];

const primeraPalabra = (texto) => texto.trim().split(' ')[0];

export function resumenPersona(usuario) {
    if (!usuario) {
        return {
            id: null,
            nombres: '',
            apellidos: '',
            nombreCompleto: 'Usuario no disponible',
            nombreCorto: 'Usuario',
            iniciales: '?',
            carrera: '',
            ciclo: null,
            promedio: null,
        };
    }
    return {
        id: usuario.id,
        nombres: usuario.nombres,
        apellidos: usuario.apellidos,
        nombreCompleto: `${usuario.nombres} ${usuario.apellidos}`,
        nombreCorto: `${primeraPalabra(usuario.nombres)} ${primeraPalabra(usuario.apellidos)}`,
        iniciales: `${usuario.nombres.trim()[0]}${usuario.apellidos.trim()[0]}`.toUpperCase(),
        carrera: usuario.carrera ?? '',
        ciclo: usuario.ciclo ?? null,
        promedio: usuario.perfilTutor ? usuario.perfilTutor.promedio : null,
    };
}

/**
 * Convierte una fila de Sequelize a la forma de `Sesion` del contrato (planificacion.md §10.2),
 * con los resúmenes `tutor` y `estudiante` que consume la interfaz.
 */
function aPlano(fila) {
    const sesion = fila.toJSON();
    return {
        codigo: sesion.codigo,
        tutorId: sesion.tutorId,
        estudianteId: sesion.estudianteId,
        curso: { codigo: sesion.cursoCodigo, nombre: sesion.cursoNombre },
        tema: sesion.tema,
        fecha: sesion.fecha,
        horaInicio: sesion.horaInicio,
        horaFin: sesion.horaFin,
        modalidad: sesion.modalidad,
        enlaceSesion: sesion.enlaceSesion ?? null,
        estado: sesion.estado,
        motivoRechazo: sesion.motivoRechazo ?? null,
        horarioAlternativo: sesion.horarioAlternativo ?? null,
        canceladaPor: sesion.canceladaPor ?? null,
        trazabilidad: (sesion.trazabilidad ?? []).map((evento) => {
            const registro = {
                fecha: fechaHoraLima(new Date(evento.fecha)),
                evento: evento.evento,
                actor: evento.actor,
            };
            if (evento.detalle) registro.detalle = evento.detalle;
            return registro;
        }),
        tutor: resumenPersona(sesion.tutor),
        estudiante: resumenPersona(sesion.estudiante),
    };
}

/**
 * Acceso a datos de la agenda de sesiones (HU-4). Es la única capa que habla con Sequelize;
 * el servicio (services/sesiones.service.js) la recibe por inyección.
 * Todas las lecturas devuelven objetos planos con la forma del contrato.
 */
export class SesionesRepository extends RepositoryBase {
    constructor() {
        super(Sesion);
    }

    /**
     * Ejecuta `funcion(transaccion)` dentro de una transacción y, antes, toma un bloqueo
     * de PostgreSQL que vale solo durante la transacción. Así dos escrituras de la agenda
     * no se ejecutan a la vez y la validación de solapamiento no se puede "adelantar".
     * (Con la carga de este proyecto, un bloqueo global es la opción más simple y segura.)
     */
    async transaccion(funcion) {
        return sequelize.transaction(async (transaccion) => {
            await sequelize.query('SELECT pg_advisory_xact_lock(:clave)', {
                replacements: { clave: CLAVE_BLOQUEO_AGENDA },
                transaction: transaccion,
            });
            return funcion(transaccion);
        });
    }

    async buscarUsuario(id, transaccion) {
        return Usuario.findByPk(id, {
            attributes: ['id', 'nombres', 'apellidos', 'estado', 'rol'],
            transaction: transaccion,
            raw: true,
        });
    }

    /** Datos del tutor que importan para solicitar: si está activo, su modalidad y sus cursos. */
    async buscarPerfilTutor(tutorId, transaccion) {
        const perfil = await PerfilTutor.findOne({
            where: { tutorId },
            attributes: ['activo', 'modalidad'],
            transaction: transaccion,
            raw: true,
        });
        if (!perfil) return null;

        const cursos = await CursoTutor.findAll({
            where: { tutorId },
            attributes: ['codigo', 'nombre'],
            order: [['codigo', 'ASC']],
            transaction: transaccion,
            raw: true,
        });
        return { activo: perfil.activo, modalidad: perfil.modalidad, cursos };
    }

    async buscarPorCodigo(codigo, transaccion) {
        const filas = await Sesion.findAll({
            where: { codigo },
            include: [...INCLUDE_PERSONAS, INCLUDE_TRAZABILIDAD],
            order: ORDEN_TRAZABILIDAD,
            transaction: transaccion,
        });
        return filas.length > 0 ? aPlano(filas[0]) : null;
    }

    /** Sesiones de la persona; `rol` limita a las que tiene como tutor o como estudiante. */
    async listar({ usuarioId, rol, estado, desde, hasta }) {
        const donde = {};
        if (rol === 'tutor') donde.tutorId = usuarioId;
        else if (rol === 'estudiante') donde.estudianteId = usuarioId;
        else donde[Op.or] = [{ tutorId: usuarioId }, { estudianteId: usuarioId }];

        if (estado) donde.estado = estado;
        if (desde && hasta) donde.fecha = { [Op.between]: [desde, hasta] };
        else if (desde) donde.fecha = { [Op.gte]: desde };
        else if (hasta) donde.fecha = { [Op.lte]: hasta };

        const filas = await Sesion.findAll({
            where: donde,
            include: [...INCLUDE_PERSONAS, INCLUDE_TRAZABILIDAD],
            order: [['fecha', 'ASC'], ['horaInicio', 'ASC'], ...ORDEN_TRAZABILIDAD],
        });
        return filas.map(aPlano);
    }

    /**
     * Sesiones programadas o pendientes de cualquiera de las personas en una fecha:
     * son las únicas que pueden chocar con un bloque nuevo (ver reglasSesion.buscarSolapamiento).
     */
    async sesionesDeUsuariosEnFecha(usuarioIds, fecha, transaccion) {
        const filas = await Sesion.findAll({
            where: {
                fecha,
                estado: { [Op.in]: ['programada', 'pendiente'] },
                [Op.or]: [{ tutorId: { [Op.in]: usuarioIds } }, { estudianteId: { [Op.in]: usuarioIds } }],
            },
            include: INCLUDE_PERSONAS,
            transaction: transaccion,
        });
        return filas.map(aPlano);
    }

    /**
     * Crea una solicitud y su primer evento. El número del código sale de la secuencia de
     * PostgreSQL, que es atómica: `TU-<año>-<id con 4 dígitos>`.
     */
    async crear(datos, evento, anio, transaccion) {
        const [fila] = await sequelize.query("SELECT nextval(pg_get_serial_sequence('sesiones', 'id')) AS id", {
            type: QueryTypes.SELECT,
            transaction: transaccion,
        });
        const numero = Number(fila.id);
        const codigo = generarCodigo(numero, anio);

        await Sesion.create({ ...datos, id: numero, codigo }, { transaction: transaccion });
        await TrazabilidadSesion.create({ sesionId: numero, ...evento }, { transaction: transaccion });
        return this.buscarPorCodigo(codigo, transaccion);
    }

    /** Aplica `cambios` (columnas de la tabla) y agrega los eventos de trazabilidad. */
    async actualizar(codigo, cambios, eventos, transaccion) {
        const fila = await Sesion.findOne({ where: { codigo }, attributes: ['id'], transaction: transaccion });
        await Sesion.update(cambios, { where: { id: fila.id }, transaction: transaccion });
        if (eventos.length > 0) {
            await TrazabilidadSesion.bulkCreate(
                eventos.map((evento) => ({ sesionId: fila.id, ...evento })),
                { transaction: transaccion }
            );
        }
        return this.buscarPorCodigo(codigo, transaccion);
    }

    /** Bloques con sesión programada de un tutor, sin ningún dato personal. */
    async bloquesOcupados(tutorId, desde, hasta) {
        return Sesion.findAll({
            where: { tutorId, estado: 'programada', fecha: { [Op.between]: [desde, hasta] } },
            attributes: ['fecha', 'horaInicio', 'horaFin'],
            order: [['fecha', 'ASC'], ['horaInicio', 'ASC']],
            raw: true,
        });
    }
}

export default new SesionesRepository();
