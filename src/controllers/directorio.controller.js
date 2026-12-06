import service from '../services/directorio.service.js';

const manejar = (accion) => (req, res, next) => accion(req, res).catch(next);

const listar = manejar(async (req, res) => {
  res.status(200).json(await service.listarTutores(req.query));
});

const obtener = manejar(async (req, res) => {
  res.status(200).json(await service.obtenerTutor(req.params.id));
});

const disponibilidad = manejar(async (req, res) => {
  res
    .status(200)
    .json(await service.obtenerDisponibilidadSemanal(req.params.id, req.query));
});

export default { listar, obtener, disponibilidad };
