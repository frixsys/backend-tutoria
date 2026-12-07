import 'dotenv/config';
import { sequelize } from '../models/relaciones.js';
import { migrateUsuarios } from './migrate-usuarios.js';
import { migratePerfilesTutor } from './migrate-perfiles-tutor.js';
import { migrateCursosTutor } from './migrate-cursos-tutor.js';
import { migrateDisponibilidad } from './migrate-disponibilidad.js';
import { migrateSesiones } from './migrate-sesiones.js';
import migrarEsquema from './migrate-esquema.js';

/**
 * Sincroniza las tablas base en PostgreSQL y ejecuta en orden todas las migraciones semilla.
 */
async function migrateAll() {
  try {
    await sequelize.authenticate();
    console.log('Conexión a PostgreSQL establecida.');

    await migrarEsquema();
    console.log('Tablas sincronizadas en PostgreSQL.');

    await migrateUsuarios();
    await migratePerfilesTutor();
    await migrateCursosTutor();
    await migrateDisponibilidad();
    await migrateSesiones();

    console.log('Migración completa finalizada correctamente.');
  } catch (error) {
    console.error('Error al ejecutar la migración completa:', error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

migrateAll();
