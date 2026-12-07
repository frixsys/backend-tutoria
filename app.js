import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import errorHandler from './src/middlewares/errorHandler.js';
import tutoresRoutes from './src/routes/tutores.routes.js';
import valoracionesRoutes from './src/routes/valoraciones.routes.js';
import sesionesRoutes from './src/routes/sesiones.routes.js';
import autenticacionRoutes from './src/routes/autenticacion.routes.js';
import usuariosRoutes from './src/routes/usuarios.routes.js';
import cierresRoutes from './src/routes/cierres.routes.js';

const app = express();
app.set('trust proxy', 1);

function obtenerOrigenesPermitidos() {
  return (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((origen) => origen.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);

    const limpio = origin.replace(/\/$/, '');
    const permitidos = obtenerOrigenesPermitidos();
    if (permitidos.includes(limpio)) {
      return callback(null, true);
    }

    if (
      process.env.NODE_ENV !== 'production' &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(limpio)
    ) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  credentials: true,
};

const limitadorAuth = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT) || 50,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'Demasiados intentos. Intenta nuevamente en unos minutos.',
    detalles: null,
  },
});

// Cabeceras de seguridad y middlewares base
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(corsOptions));
app.use(express.json());

/**
 * Manejador compartido para verificar que la API está operativa.
 */
const verificarEstado = (req, res) => {
  res.status(200).json({
    estado: 'ok',
    mensaje: 'API Tutorías entre Pares operativa',
  });
};

// Rutas de verificación de estado
app.get('/', verificarEstado);
app.get('/api/health', verificarEstado);

// Limitación de tasa en rutas públicas de autenticación y recuperación
app.use('/api/auth/login', limitadorAuth);
app.use('/api/auth/registro', limitadorAuth);
app.use('/api/auth/recuperar', limitadorAuth);
app.use('/api/auth/restablecer', limitadorAuth);
app.use('/api/auth/registro-coordinador', limitadorAuth);

// Rutas de la API
app.use('/api/auth', autenticacionRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/tutores', tutoresRoutes);
// Las rutas específicas de cierres y material preceden al detalle /:codigo de la agenda.
app.use('/api/sesiones', cierresRoutes);
app.use('/api/sesiones', sesionesRoutes);
app.use('/api/valoraciones', valoracionesRoutes);

// Respuesta JSON uniforme para rutas inexistentes
app.use((req, res) => {
  res.status(404).json({
    error: 'Ruta no encontrada.',
    detalles: { codigo: 'NO_ENCONTRADA', campos: {} },
  });
});

// Manejador global de errores HTTP (siempre al final de la cadena)
app.use(errorHandler);

export default app;
