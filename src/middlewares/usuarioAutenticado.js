import jwt from 'jsonwebtoken';
import repository from '../repositories/usuarios.repository.js';
import errorHttp from '../utils/errorHttp.js';

export async function verificarUsuario(req) {
  const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '')?.[1];
  if (!token) throw errorHttp(401, 'Se requiere un token de acceso.');

  const secreto = process.env.JWT_SECRET;
  if (!secreto) throw errorHttp(503, 'La autenticación no está configurada.');

  let identidad;
  try {
    identidad = jwt.verify(token, secreto, { algorithms: ['HS256'] });
  } catch {
    throw errorHttp(401, 'El token de acceso es inválido o ha vencido.');
  }

  const id = typeof identidad?.sub === 'string'
    ? identidad.sub
    : typeof identidad?.id === 'string'
      ? identidad.id
      : '';

  if (!id || id.length > 50 || !Number.isFinite(identidad?.exp)) {
    throw errorHttp(401, 'El token de acceso es inválido.');
  }

  const usuario = await repository.findOne(id, {
    attributes: ['id', 'rol', 'estado', 'nombres', 'apellidos', 'tokenVersion'],
  });
  if (!usuario) throw errorHttp(401, 'La cuenta autenticada no existe.');

  const versionToken = identidad.tokenVersion ?? 0;
  const versionCuenta = usuario.tokenVersion ?? 0;
  if (versionToken !== versionCuenta) {
    throw errorHttp(401, 'La sesión ya no es válida. Inicia sesión nuevamente.');
  }

  return usuario.get({ plain: true });
}

export default async function usuarioAutenticado(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const usuario = await verificarUsuario(req);
    if (usuario.estado !== 'activo') throw errorHttp(403, 'Se requiere una cuenta activa.');
    req.usuario = usuario;
    req.usuarioAutenticado = usuario;
    req.usuarioId = usuario.id;
    req.usuarioRoles = usuario.rol;
    next();
  } catch (error) {
    next(error);
  }
}

export function requiereRol(...roles) {
  return (req, res, next) => {
    if (!Array.isArray(req.usuarioRoles)) {
      return next(errorHttp(401, 'Usuario no autenticado.'));
    }
    if (!roles.some((rol) => req.usuarioRoles.includes(rol))) {
      return next(errorHttp(403, 'No tienes permiso para acceder.'));
    }
    return next();
  };
}
