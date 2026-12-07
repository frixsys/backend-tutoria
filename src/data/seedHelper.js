import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sequelize from '../config/database.js';
import '../models/relaciones.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DATA_DIR = process.env.RUTA_SEMILLA
  ? path.resolve(process.env.RUTA_SEMILLA)
  : path.resolve(__dirname, '../../../PROYECTO/src/data');

export function leerSemillaJSON(nombreArchivo) {
  const ruta = path.join(FRONTEND_DATA_DIR, nombreArchivo);
  const contenido = fs.readFileSync(ruta, 'utf8');
  return JSON.parse(contenido);
}

export async function ejecutarStandalone(fn) {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: false });
    await fn();
  } catch (error) {
    console.error('Error durante la migración:', error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

/**
 * Determina si el módulo actual fue invocado directamente desde CLI.
 * @param {string} metaUrl
 */
export function esEjecucionDirecta(metaUrl) {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(metaUrl);
}
