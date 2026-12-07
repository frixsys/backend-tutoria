import usuarioAutenticado from './usuarioAutenticado.js';

/**
 * Exige un JWT válido en `Authorization: Bearer <token>` y deja los datos del
 * usuario autenticado en `req.usuario`, `req.usuarioAutenticado`, `req.usuarioId` y `req.usuarioRoles`.
 */
export const autenticar = usuarioAutenticado;

export default autenticar;
