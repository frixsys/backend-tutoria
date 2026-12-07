import express from 'express';
import cors from 'cors';
import errorHandler from './src/middlewares/errorHandler.js';
import tutoresRoutes from './src/routes/tutores.routes.js';
import valoracionesRoutes from './src/routes/valoraciones.routes.js';
import sesionesRoutes from './src/routes/sesiones.routes.js';
import authDemoRoutes from './src/routes/authDemo.routes.js';
import autenticacionRoutes from './src/routes/autenticacion.routes.js';
import usuariosRoutes from './src/routes/usuarios.routes.js';
import hu5Routes from './src/routes/hu5.routes.js';

const app = express();

// Middlewares base
app.use(cors());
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

// ============================================================================
// Rutas por historia funcional
// ============================================================================
// app.use('/api/auth', authRoutes);             // HU-1: Autenticación y acceso
app.use('/api/auth', authDemoRoutes);            // Token de demostración (se reemplaza con HU-1)
// app.use('/api/usuarios', usuariosRoutes);     // HU-1 / HU-7: Cuentas y gestión de usuarios
// app.use('/api/tutores', tutoresRoutes);       // HU-2 / HU-3: Perfil, disponibilidad y directorio
app.use('/api/tutores', tutoresRoutes);
app.use('/api/sesiones', sesionesRoutes);     // HU-4 / HU-5: Agenda, desarrollo y cierre
app.use('/api/auth', autenticacionRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/tutores', tutoresRoutes);
// Las rutas específicas de HU-5 preceden al detalle /:codigo de la agenda.
app.use('/api/sesiones', hu5Routes);
app.use('/api/valoraciones', valoracionesRoutes);

// Manejador global de errores HTTP (siempre al final de la cadena)
app.use(errorHandler);

export default app;
