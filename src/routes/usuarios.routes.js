
import { Router } from 'express';
import controller from '../controllers/usuarios.controller.js';
import usuarioAutenticado from '../middlewares/usuarioAutenticado.js';

const router = Router();

// Todas las rutas requieren autenticacion.
router.use(usuarioAutenticado);

// Consulta mi cuenta.
router.get('/me', controller.obtenerCuenta);

// Actualiza mis datos personales.
router.patch('/me', controller.actualizarCuenta);

// Cambia mi contrasena.
router.patch(
  '/me/contrasena',
  controller.cambiarContrasena
);

export default router;
