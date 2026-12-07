import service from '../services/tutores.service.js';

const manejar = (accion) => (req, res, next) =>
  Promise.resolve(accion(req, res)).catch(next);

const activarTutor = manejar(async (req, res) => {
  const resultado = await service.activarTutor(req.usuarioId, req.body);
  res.status(200).json(resultado);
});

const obtenerMiPerfil = manejar(async (req, res) => {
  const resultado = await service.obtenerMiPerfil(req.usuarioId);
  res.status(200).json(resultado);
});

const actualizarMiPerfil = manejar(async (req, res) => {
  const resultado = await service.actualizarMiPerfil(
    req.usuarioId,
    req.body
  );
  res.status(200).json(resultado);
});

const listarCursos = manejar(async (req, res) => {
  const resultado = await service.listarCursos(req.usuarioId);
  res.status(200).json(resultado);
});

const crearCurso = manejar(async (req, res) => {
  const resultado = await service.crearCurso(req.usuarioId, req.body);
  res.status(201).json(resultado);
});

const actualizarCurso = manejar(async (req, res) => {
  const resultado = await service.actualizarCurso(
    req.usuarioId,
    req.params.codigo,
    req.body
  );
  res.status(200).json(resultado);
});

const eliminarCurso = manejar(async (req, res) => {
  const resultado = await service.eliminarCurso(
    req.usuarioId,
    req.params.codigo
  );
  res.status(200).json(resultado);
});

const obtenerDisponibilidad = manejar(async (req, res) => {
  const resultado = await service.obtenerDisponibilidad(req.usuarioId);
  res.status(200).json(resultado);
});

const actualizarDisponibilidadRecurrente = manejar(async (req, res) => {
  const resultado = await service.actualizarDisponibilidadRecurrente(
    req.usuarioId,
    req.body
  );
  res.status(200).json(resultado);
});

const crearExcepcion = manejar(async (req, res) => {
  const resultado = await service.crearExcepcion(
    req.usuarioId,
    req.body
  );
  res.status(201).json(resultado);
});

const eliminarExcepcion = manejar(async (req, res) => {
  const resultado = await service.eliminarExcepcion(
    req.usuarioId,
    req.params.id
  );
  res.status(200).json(resultado);
});

export default {
  activarTutor,
  obtenerMiPerfil,
  actualizarMiPerfil,
  listarCursos,
  crearCurso,
  actualizarCurso,
  eliminarCurso,
  obtenerDisponibilidad,
  actualizarDisponibilidadRecurrente,
  crearExcepcion,
  eliminarExcepcion,
};
