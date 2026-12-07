import service from '../services/valoraciones.service.js';

// Express 4 requiere reenviar los rechazos al manejador de errores.
const manejar = (accion) => (req, res, next) => accion(req, res).catch(next);

const crear = manejar(async (req, res) => {
  res.status(201).json(await service.crear(req.estudianteId, req.body));
});

const listarPropias = manejar(async (req, res) => {
  res.json(await service.listarPropias(req.estudianteId, req.query.curso));
});

const actualizar = manejar(async (req, res) => {
  res.json(await service.actualizar(req.estudianteId, req.params.id, req.body));
});

const eliminar = manejar(async (req, res) => {
  await service.eliminar(req.estudianteId, req.params.id);
  res.status(204).end();
});

const resenas = manejar(async (req, res) => {
  res.json(await service.resenas(req.params.tutorId, req.query.puntaje));
});

const resenasRecibidas = manejar(async (req, res) => {
  res.json(await service.resenas(req.usuarioId, req.query.puntaje, true));
});

const ranking = manejar(async (req, res) => {
  res.json(await service.ranking(req.query.curso, req.query.carrera));
});

export default { crear, listarPropias, actualizar, eliminar, resenas, resenasRecibidas, ranking };
