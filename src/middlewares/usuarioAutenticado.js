
import jwt from 'jsonwebtoken';
import repository from '../repositories/usuarios.repository.js';
import errorHttp from '../utils/errorHttp.js';

export default async function usuarioAutenticado(
  req, res, next
) {

  try {

    // Obtiene el token enviado en Authorization.
    const token = /^Bearer (\S+)$/i.exec(
      req.get('Authorization') || ''
    )?.[1];

    if (!token) {
      throw errorHttp(
        401,
        'Se requiere un token de acceso.'
      );
    }

    const secreto = process.env.JWT_SECRET;

    if (!secreto) {
      throw errorHttp(
        503,
        'La autenticacion no esta configurada.'
      );
    }

    let identidad;

    // Comprueba que el token sea valido.
    try {
      identidad = jwt.verify(token, secreto, {
        algorithms: ['HS256']
      });
    } catch {
      throw errorHttp(
        401,
        'El token es invalido o ha vencido.'
      );
    }

    // Valida la identidad contenida en el token.
    if (
      typeof identidad?.sub !== 'string' ||
      !identidad.sub ||
      identidad.sub.length > 50 ||
      !Number.isFinite(identidad.exp)
    ) {
      throw errorHttp(
        401,
        'El token de acceso es invalido.'
      );
    }

    // Consulta el usuario en la base de datos.
    const usuario = await repository.findOne(
      identidad.sub,
      {
        attributes: ['id', 'rol', 'estado']
      }
    );

    if (!usuario) {
      throw errorHttp(
        401,
        'La cuenta autenticada no existe.'
      );
    }

    if (usuario.estado !== 'activo') {
      throw errorHttp(
        403,
        'La cuenta no se encuentra activa.'
      );
    }

    // Guarda la identidad para los controladores.
    req.usuarioId = usuario.id;
    req.usuarioRoles = usuario.rol;

    // Permite continuar con la peticion.
    next();

  } catch (error) {
    next(error);
  }
}

// Middleware para restringir el acceso por rol.
export function requiereRol(...roles) {

  return (req, res, next) => {

    if (!Array.isArray(req.usuarioRoles)) {
      return next(
        errorHttp(401, 'Usuario no autenticado.')
      );
    }

    const autorizado = roles.some(
      rol => req.usuarioRoles.includes(rol)
    );

    if (!autorizado) {
      return next(
        errorHttp(403, 'No tienes permiso para acceder.')
      );
    }

    next();
  };
}
