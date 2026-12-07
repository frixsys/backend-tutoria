import { Router } from 'express';
import controller from '../controllers/valoraciones.controller.js';
import estudianteAutenticado from '../middlewares/estudianteAutenticado.js';
import usuarioAutenticado, { requiereRol } from '../middlewares/usuarioAutenticado.js';

const router = Router();

router.get('/ranking', estudianteAutenticado, controller.ranking);
router.get('/tutores/:tutorId/resenas', controller.resenas);
router.get('/mis-calificaciones', estudianteAutenticado, controller.listarPropias);
router.get('/resenas-recibidas', usuarioAutenticado, requiereRol('tutor'), controller.resenasRecibidas);
router.post('/', estudianteAutenticado, controller.crear);
router.patch('/:id', estudianteAutenticado, controller.actualizar);
router.delete('/:id', estudianteAutenticado, controller.eliminar);

export default router;
