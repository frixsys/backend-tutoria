import 'dotenv/config';
import { sequelize } from '../models/relaciones.js';
import { migrateUsuarios } from './migrate-usuarios.js';
import { migratePerfilesTutor } from './migrate-perfiles-tutor.js';
import { migrateCursosTutor } from './migrate-cursos-tutor.js';
import { migrateDisponibilidad } from './migrate-disponibilidad.js';
import migrarEsquemaHu5 from './migrate-esquema-hu5.js';

/**
 * Sincroniza las tablas base en PostgreSQL y ejecuta en orden todas las migraciones semilla.
 */
async function migrateAll() {
  try {
    await sequelize.authenticate();
    console.log('Conexión a PostgreSQL establecida.');

    await sequelize.sync({ alter: false });
    await migrarEsquemaHu5();
    console.log('Tablas sincronizadas en PostgreSQL.');

    await migrateUsuarios();
    await migratePerfilesTutor();
    await migrateCursosTutor();
    await migrateDisponibilidad();

    console.log('Migración completa finalizada correctamente.');
  } catch (error) {
    console.error('Error al ejecutar la migración completa:', error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

migrateAll();
