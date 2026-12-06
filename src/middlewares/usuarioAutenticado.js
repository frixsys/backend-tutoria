import jwt from 'jsonwebtoken';
import Usuario from '../models/Usuario.js';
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
  if (typeof identidad?.sub !== 'string' || !identidad.sub || identidad.sub.length > 50
    || !Number.isFinite(identidad.exp)) {
    throw errorHttp(401, 'El token de acceso es inválido.');
  }

  const usuario = await Usuario.findByPk(identidad.sub, { attributes: ['id', 'rol', 'estado', 'nombres', 'apellidos'] });
  if (!usuario) throw errorHttp(401, 'La cuenta autenticada no existe.');
  return usuario;
}

export default async function usuarioAutenticado(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const usuario = await verificarUsuario(req);
    if (usuario.estado !== 'activo') throw errorHttp(403, 'Se requiere una cuenta activa.');
    req.usuarioAutenticado = usuario;
    next();
  } catch (error) {
    next(error);
  }
}
