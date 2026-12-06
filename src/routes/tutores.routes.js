import { Router } from 'express';
import controller from '../controllers/directorio.controller.js';

const router = Router();

// Nota de coordinación con HU-2: las rutas privadas (/mi-perfil, /cursos, /disponibilidad)
// deben declararse antes de la ruta dinámica pública /:id.
router.get('/', controller.listar);
router.get('/:id', controller.obtener);
router.get('/:id/disponibilidad', controller.disponibilidad);

export default router;
