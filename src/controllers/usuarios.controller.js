
import service from '../services/usuarios.service.js';

// Envia los errores al middleware global.
const manejar = (accion) => (req, res, next) =>
  accion(req, res).catch(next);

// Consulta los datos personales.
const obtenerCuenta = manejar(async (req, res) => {
  res.json(
    await service.obtenerCuenta(req.usuarioId)
  );
});

// Actualiza los datos personales.
const actualizarCuenta = manejar(async (req, res) => {
  res.json(
    await service.actualizarCuenta(
      req.usuarioId,
      req.body
    )
  );
});

// Cambia la contrasena.
const cambiarContrasena = manejar(async (req, res) => {
  res.json(
    await service.cambiarContrasena(
      req.usuarioId,
      req.body
    )
  );
});

export default {
  obtenerCuenta,
  actualizarCuenta,
  cambiarContrasena
};
