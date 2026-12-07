import { verificarUsuario } from './usuarioAutenticado.js';
import errorHttp from '../utils/errorHttp.js';

export default async function estudianteAutenticado(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const usuario = await verificarUsuario(req);
    if (usuario.estado !== 'activo' || !usuario.rol.includes('estudiante')) {
      throw errorHttp(403, 'Se requiere una cuenta activa con rol de estudiante.');
    }

    req.usuario = usuario;
    req.usuarioAutenticado = usuario;
    req.usuarioId = usuario.id;
    req.usuarioRoles = usuario.rol;
    req.estudianteId = usuario.id;
    next();
  } catch (error) {
    next(error);
  }
}
