/**
 * Envuelve un controlador async para que cualquier error llegue al errorHandler.
 * Express 4 no captura por sí solo los errores de funciones async.
 */
export const asyncHandler = (controlador) => (req, res, next) =>
    Promise.resolve(controlador(req, res, next)).catch(next);

export default asyncHandler;
