import { verificarUsuario } from './usuarioAutenticado.js';
import errorHttp from '../utils/errorHttp.js';

export default async function estudianteAutenticado(req, res, next) {
  try {
    const usuario = await verificarUsuario(req);
    if (usuario.estado !== 'activo' || !usuario.rol.includes('estudiante')) {
      throw errorHttp(403, 'Se requiere una cuenta activa con rol de estudiante.');
    }

    req.estudianteId = usuario.id;
    next();
  } catch (error) {
    next(error);
  }
}
