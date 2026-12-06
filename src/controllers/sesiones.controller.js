import { crearServicioSesiones } from '../services/sesiones.service.js';
import sesionesRepository from '../repositories/sesiones.repository.js';

/**
 * Controlador de la agenda de sesiones (HU-4). Solo traduce HTTP ↔ servicio:
 * lee parámetros, llama al servicio y responde. Las reglas están en services/.
 * Los errores (ErrorNegocio) los responde middlewares/errorHandler.js.
 */
const servicio = crearServicioSesiones(sesionesRepository);

export async function listar(req, res) {
    const { rol, estado, desde, hasta } = req.query;
    res.json(await servicio.listar(req.usuario, { rol, estado, desde, hasta }));
}

export async function obtener(req, res) {
    res.json(await servicio.obtener(req.usuario, req.params.codigo));
}

export async function bloquesOcupados(req, res) {
    const { tutorId, desde, hasta } = req.query;
    res.json(await servicio.bloquesOcupados(tutorId, desde, hasta));
}

export async function solicitar(req, res) {
    res.status(201).json(await servicio.solicitar(req.usuario, req.body));
}

export async function aceptar(req, res) {
    res.json(await servicio.aceptar(req.usuario, req.params.codigo));
}

export async function rechazar(req, res) {
    res.json(await servicio.rechazar(req.usuario, req.params.codigo, req.body?.motivo));
}

export async function proponerHorario(req, res) {
    const { fecha, horaInicio, horaFin, mensaje } = req.body ?? {};
    res.json(await servicio.proponerHorario(req.usuario, req.params.codigo, { fecha, horaInicio, horaFin }, mensaje));
}

export async function aceptarPropuesta(req, res) {
    res.json(await servicio.aceptarPropuesta(req.usuario, req.params.codigo));
}

export async function rechazarPropuesta(req, res) {
    res.json(await servicio.rechazarPropuesta(req.usuario, req.params.codigo));
}

export async function cancelar(req, res) {
    res.json(await servicio.cancelar(req.usuario, req.params.codigo));
}
