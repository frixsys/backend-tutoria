
import { Router } from 'express';
import controller from '../controllers/autenticacion.controller.js';
import usuarioAutenticado from '../middlewares/usuarioAutenticado.js';

const router = Router();

// Rutas publicas.
router.post('/registro', controller.registrar);
router.post('/login', controller.ingresar);
// HU-1: Recuperacion de contrasena.
router.post('/recuperar', controller.recuperar);
router.post('/restablecer', controller.restablecer);

// HU-1: Registro de coordinador por invitacion.
router.post(
  '/registro-coordinador',
  controller.registrarCoordinador
);

// Rutas protegidas.
router.get(
  '/me',
  usuarioAutenticado,
  controller.obtenerIdentidad
);

router.post(
  '/logout',
  usuarioAutenticado,
  controller.cerrarSesion
);

export default router;
