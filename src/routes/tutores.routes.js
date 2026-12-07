import { Router } from 'express';
import directorioController from '../controllers/directorio.controller.js';
import tutoresController from '../controllers/tutores.controller.js';
import usuarioAutenticado, {
  requiereRol,
} from '../middlewares/usuarioAutenticado.js';

const router = Router();

router.post(
  '/activar',
  usuarioAutenticado,
  requiereRol('estudiante', 'tutor'),
  tutoresController.activarTutor
);

router.get(
  '/mi-perfil',
  usuarioAutenticado,
  requiereRol('tutor'),
  tutoresController.obtenerMiPerfil
);

router.patch(
  '/mi-perfil',
  usuarioAutenticado,
  requiereRol('tutor'),
  tutoresController.actualizarMiPerfil
);

router.get(
  '/cursos',
  usuarioAutenticado,
  requiereRol('tutor'),
  tutoresController.listarCursos
);

router.post(
  '/cursos',
  usuarioAutenticado,
  requiereRol('tutor'),
  tutoresController.crearCurso
);

router.patch(
  '/cursos/:codigo',
  usuarioAutenticado,
  requiereRol('tutor'),
  tutoresController.actualizarCurso
);

router.delete(
  '/cursos/:codigo',
  usuarioAutenticado,
  requiereRol('tutor'),
  tutoresController.eliminarCurso
);

router.get(
  '/disponibilidad',
  usuarioAutenticado,
  requiereRol('tutor'),
  tutoresController.obtenerDisponibilidad
);

router.put(
  '/disponibilidad/recurrente',
  usuarioAutenticado,
  requiereRol('tutor'),
  tutoresController.actualizarDisponibilidadRecurrente
);

router.post(
  '/disponibilidad/excepciones',
  usuarioAutenticado,
  requiereRol('tutor'),
  tutoresController.crearExcepcion
);

router.delete(
  '/disponibilidad/excepciones/:id',
  usuarioAutenticado,
  requiereRol('tutor'),
  tutoresController.eliminarExcepcion
);

router.get('/', directorioController.listar);
router.get('/:id/disponibilidad', directorioController.disponibilidad);
router.get('/:id', directorioController.obtener);

export default router;
