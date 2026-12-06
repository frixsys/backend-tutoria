import jwt from 'jsonwebtoken';
import { Usuario } from '../models/relaciones.js';
import ErrorNegocio from '../services/errorNegocio.js';
import asyncHandler from './asyncHandler.js';

/**
 * Exige un JWT válido en la cabecera `Authorization: Bearer <token>` y deja a la persona
 * autenticada en `req.usuario` ({ id, nombres, apellidos, rol, estado }).
 *
 * El token lo emite el inicio de sesión (HU-1) firmado con JWT_SECRET y debe llevar el
 * id del usuario en el campo `id` (o `sub`): { id: 'u-101' }. Mientras el login del
 * backend no exista, se puede generar uno de prueba con `npm run token -- u-101`.
 * Si HU-1 entrega su propio middleware de autenticación, puede reemplazar este archivo
 * siempre que siga dejando `req.usuario` con esos campos.
 */
export const autenticar = asyncHandler(async (req, res, next) => {
    const secreto = process.env.JWT_SECRET;
    if (!secreto) {
        const error = new Error('El servidor no tiene configurado JWT_SECRET.');
        error.statusCode = 500;
        throw error;
    }

    const [esquema, token] = (req.headers.authorization ?? '').split(' ');
    if (esquema !== 'Bearer' || !token) {
        throw new ErrorNegocio(401, 'NO_AUTENTICADO', 'Inicia sesión para continuar.');
    }

    let carga;
    try {
        carga = jwt.verify(token, secreto, { algorithms: ['HS256'] });
    } catch {
        throw new ErrorNegocio(401, 'NO_AUTENTICADO', 'Tu sesión expiró o no es válida. Inicia sesión de nuevo.');
    }

    const id = carga.id ?? carga.sub;
    const usuario = id
        ? await Usuario.findByPk(id, { attributes: ['id', 'nombres', 'apellidos', 'rol', 'estado'], raw: true })
        : null;
    if (!usuario) throw new ErrorNegocio(401, 'NO_AUTENTICADO', 'No reconocemos tu cuenta. Inicia sesión de nuevo.');
    if (usuario.estado !== 'activo') throw new ErrorNegocio(403, 'SIN_PERMISO', 'Tu cuenta no está activa.');

    req.usuario = usuario;
    next();
});

export default autenticar;
