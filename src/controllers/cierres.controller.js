import service from '../services/cierres.service.js';

const manejar = (accion) => (req, res, next) => accion(req, res).catch(next);

const listar = manejar(async (req, res) => {
  res.json(await service.listar(req.usuarioAutenticado, req.query));
});

const detalle = manejar(async (req, res) => {
  res.json(await service.detalle(req.usuarioAutenticado, req.params.codigo, req.query.rol));
});

const resumen = manejar(async (req, res) => {
  res.json(await service.resumen(req.usuarioAutenticado, req.query));
});

const borrador = manejar(async (req, res) => {
  res.json(await service.guardarCierre(req.usuarioAutenticado, req.params.codigo, req.body, false));
});

const cerrar = manejar(async (req, res) => {
  res.json(await service.guardarCierre(req.usuarioAutenticado, req.params.codigo, req.body, true));
});

const crearMaterial = manejar(async (req, res) => {
  res.status(201).json(await service.crearMaterial(req.usuarioAutenticado, req.params.codigo, req.body));
});

const editarMaterial = manejar(async (req, res) => {
  res.json(await service.modificarMaterial(req.usuarioAutenticado, req.params.codigo, req.params.id, req.body));
});

const eliminarMaterial = manejar(async (req, res) => {
  res.json(await service.modificarMaterial(req.usuarioAutenticado, req.params.codigo, req.params.id, undefined, true));
});

export default { listar, detalle, resumen, borrador, cerrar, crearMaterial, editarMaterial, eliminarMaterial };
