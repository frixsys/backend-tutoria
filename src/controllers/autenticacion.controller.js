import service from '../services/autenticacion.service.js';
import recuperacionService from '../services/recuperacion.service.js';
import invitacionesService from '../services/invitaciones.service.js';

// Envía los errores al middleware global de Express.
const manejar = (accion) => (req, res, next) =>
  accion(req, res).catch(next);

// Registra un nuevo estudiante.
const registrar = manejar(async (req, res) => {
  res.status(201).json(await service.registrar(req.body));
});

// Inicia sesión.
const ingresar = manejar(async (req, res) => {
  res.status(200).json(await service.ingresar(req.body));
});

// Obtiene la identidad del usuario autenticado.
const obtenerIdentidad = manejar(async (req, res) => {
  res.json(await service.obtenerIdentidad(req.usuarioId));
});

// Finaliza la sesión e invalida tokens previos.
const cerrarSesion = manejar(async (req, res) => {
  await service.cerrarSesion(req.usuarioId);
  res.status(200).json({
    mensaje: 'Sesion cerrada correctamente.',
  });
});

// Solicita la recuperación de contraseña.
const recuperar = manejar(async (req, res) => {
  res.json(await recuperacionService.solicitar(req.body));
});

// Restablece la contraseña.
const restablecer = manejar(async (req, res) => {
  res.json(await recuperacionService.restablecer(req.body));
});

// Registro de coordinador por invitación.
const registrarCoordinador = manejar(async (req, res) => {
  const usuario = await invitacionesService.registrar(req.body);
  res.status(201).json(usuario);
});

export default {
  registrar,
  ingresar,
  obtenerIdentidad,
  cerrarSesion,
  recuperar,
  restablecer,
  registrarCoordinador,
};
