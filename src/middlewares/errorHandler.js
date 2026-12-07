const ERRORES_CONEXION_BD = new Set([
  'SequelizeConnectionError',
  'SequelizeConnectionRefusedError',
  'SequelizeHostNotFoundError',
  'SequelizeAccessDeniedError',
  'SequelizeConnectionTimedOutError',
]);

/**
 * Middleware global de manejo de errores de Express.
 * Garantiza respuestas HTTP uniformes sin filtrar detalles internos.
 */
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: 'El cuerpo de la petición no es un JSON válido.',
      detalles: null,
    });
  }

  if (ERRORES_CONEXION_BD.has(err?.name)) {
    console.error('[errorHandler] Error de conexión con PostgreSQL:', err.message);
    return res.status(503).json({
      error: 'El servicio no está disponible temporalmente. Inténtalo en unos instantes.',
      detalles: null,
    });
  }

  if (Number.isInteger(err?.statusCode)) {
    return res.status(err.statusCode).json({
      error: err.message || 'No se pudo procesar la solicitud.',
      detalles: err.detalles || null,
    });
  }

  console.error('[errorHandler] Error inesperado:', err);
  return res.status(500).json({
    error: 'Error interno del servidor.',
    detalles: null,
  });
};

export default errorHandler;
