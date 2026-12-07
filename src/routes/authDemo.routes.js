import { Router } from 'express';
import jwt from 'jsonwebtoken';
import asyncHandler from '../middlewares/asyncHandler.js';
import ErrorNegocio from '../services/ErrorNegocio.js';
import { Usuario } from '../models/relaciones.js';

/**
 * Token de DEMOSTRACIÓN mientras el inicio de sesión real (HU-1) no existe en el backend.
 *
 *   POST /api/auth/demo   body: { usuarioId: "u-101" }   →   { token, usuario }
 *
 * El frontend ya valida correo y contraseña con sus cuentas de prueba; después pide aquí
 * el token de esa misma persona para poder llamar a /api/sesiones.
 * Está desactivado por defecto: hay que poner PERMITIR_TOKEN_DEMO=true en el .env.
 * Cuando HU-1 entregue /api/auth/login, borra este archivo y su línea en app.js.
 */
const router = Router();

router.post('/demo', asyncHandler(async (req, res) => {
    if (process.env.PERMITIR_TOKEN_DEMO !== 'true') {
        throw new ErrorNegocio(404, 'NO_ENCONTRADA', 'Ruta no disponible.');
    }
    const secreto = process.env.JWT_SECRET;
    if (!secreto) throw new ErrorNegocio(500, 'CONFIGURACION', 'El servidor no tiene configurado JWT_SECRET.');

    const usuarioId = typeof req.body?.usuarioId === 'string' ? req.body.usuarioId.trim() : '';
    const usuario = usuarioId
        ? await Usuario.findByPk(usuarioId, { attributes: ['id', 'nombres', 'apellidos', 'rol', 'estado'], raw: true })
        : null;
    if (!usuario || usuario.estado !== 'activo') {
        throw new ErrorNegocio(401, 'NO_AUTENTICADO', 'No reconocemos esta cuenta en el servidor.');
    }

    const token = jwt.sign({ id: usuario.id }, secreto, { algorithm: 'HS256', expiresIn: '8h' });
    res.json({ token, usuario });
}));

export default router;
