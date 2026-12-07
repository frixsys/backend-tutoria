import service from '../services/autenticacion.service.js';
import recuperacionService from '../services/recuperacion.service.js';
import invitacionesService from '../services/invitaciones.service.js';

// Envia los errores al middleware global de Express.
const manejar = (accion) => (req, res, next) =>
  accion(req, res).catch(next);

// Registra un nuevo estudiante.
const registrar = manejar(async (req, res) => {
  res.status(201).json(
    await service.registrar(req.body)
  );
});

// Inicia sesion.
const ingresar = manejar(async (req, res) => {
  res.status(200).json(
    await service.ingresar(req.body)
  );
});

// Obtiene la identidad del usuario autenticado.
const obtenerIdentidad = manejar(async (req, res) => {
  res.json(
    await service.obtenerIdentidad(req.usuarioId)
  );
});

// Finaliza la sesion en el cliente.
const cerrarSesion = manejar(async (req, res) => {
  res.status(200).json({
    mensaje: 'Sesion cerrada correctamente.'
  });
});

// Solicita la recuperacion de contrasena.
const recuperar = manejar(async (req, res) => {
  res.json(
    await recuperacionService.solicitar(req.body)
  );
});

// Restablece la contrasena.
const restablecer = manejar(async (req, res) => {
  res.json(
    await recuperacionService.restablecer(req.body)
  );
});

// HU-1: Registro por invitacion.
const registrarCoordinador = manejar(async (req, res) => {

  const usuario =
    await invitacionesService.registrar(req.body);

  res.status(201).json(usuario);

});

export default {
  registrar,
  ingresar,
  obtenerIdentidad,
  cerrarSesion,
  recuperar,
  restablecer,
  registrarCoordinador
};