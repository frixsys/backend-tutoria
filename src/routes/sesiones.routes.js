import { Router } from 'express';
import asyncHandler from '../middlewares/asyncHandler.js';
import autenticar from '../middlewares/autenticar.js';
import * as controlador from '../controllers/sesiones.controller.js';

/**
 * Rutas de la agenda de sesiones (HU-4). Se montan en app.js como /api/sesiones.
 *
 *  GET   /ocupados                     público   bloques ocupados de un tutor (?tutorId=&desde=&hasta=)
 *  GET   /                             con token mis sesiones (?rol=&estado=&desde=&hasta=)
 *  POST  /                             con token solicitar una sesión (estudiante)
 *  GET   /:codigo                      con token detalle (solo tutor o estudiante de la sesión)
 *  POST  /:codigo/aceptar              con token el tutor acepta una solicitud
 *  POST  /:codigo/rechazar             con token el tutor rechaza (body: { motivo })
 *  POST  /:codigo/proponer-horario     con token proponer otro horario / reprogramar
 *  POST  /:codigo/propuesta/aceptar    con token la otra parte acepta la propuesta
 *  POST  /:codigo/propuesta/rechazar   con token la otra parte rechaza la propuesta
 *  POST  /:codigo/cancelar             con token cancelar la solicitud o la sesión
 */
const router = Router();

// Público: la ficha del tutor lo usa sin sesión iniciada. Debe ir antes de /:codigo.
router.get('/ocupados', asyncHandler(controlador.bloquesOcupados));

// Todo lo demás exige estar autenticado.
router.use(autenticar);

router.get('/', asyncHandler(controlador.listar));
router.post('/', asyncHandler(controlador.solicitar));
router.get('/:codigo', asyncHandler(controlador.obtener));
router.post('/:codigo/aceptar', asyncHandler(controlador.aceptar));
router.post('/:codigo/rechazar', asyncHandler(controlador.rechazar));
router.post('/:codigo/proponer-horario', asyncHandler(controlador.proponerHorario));
router.post('/:codigo/propuesta/aceptar', asyncHandler(controlador.aceptarPropuesta));
router.post('/:codigo/propuesta/rechazar', asyncHandler(controlador.rechazarPropuesta));
router.post('/:codigo/cancelar', asyncHandler(controlador.cancelar));

export default router;
