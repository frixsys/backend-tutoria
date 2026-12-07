import 'dotenv/config';
import bcrypt from 'bcrypt';
import { Usuario } from '../models/relaciones.js';
import {
  ejecutarStandalone,
  esEjecucionDirecta,
  leerSemillaJSON,
} from './seedHelper.js';

export const CONTRASENA_DEMO = 'Tutorias2026!';

const CODIGOS_ULIMA_ESTUDIANTES = {
  'u-101': '20240930',
  'u-102': '20241845',
  'u-103': '20232012',
  'u-104': '20240317',
  'u-105': '20242154',
  'u-106': '20250408',
};

/**
 * Genera el correo institucional ULima con código de 8 dígitos (YYYYXXXX@aloe.ulima.edu.pe)
 * cuando la semilla de estudiante no lo incluye.
 */
function construirCorreoEstudiante(persona, indice) {
  if (persona.correo) return persona.correo.trim().toLowerCase();

  const codigo =
    CODIGOS_ULIMA_ESTUDIANTES[persona.id] ||
    `2024${String(1000 + indice).padStart(4, '0')}`;
  return `${codigo}@aloe.ulima.edu.pe`;
}

/**
 * Migra los usuarios base (tutores y estudiantes semilla) hacia la tabla `usuarios`.
 */
export async function migrateUsuarios() {
  const tutores = leerSemillaJSON('tutores.json');
  const estudiantes = leerSemillaJSON('estudiantes.json');
  const passwordHash = await bcrypt.hash(CONTRASENA_DEMO, 10);

  const registros = [...tutores, ...estudiantes];
  let procesados = 0;

  for (const [indice, persona] of registros.entries()) {
    await Usuario.upsert({
      id: persona.id,
      nombres: persona.nombres,
      apellidos: persona.apellidos,
      correo: construirCorreoEstudiante(persona, indice),
      passwordHash: persona.passwordHash || passwordHash,
      rol: Array.isArray(persona.rol) && persona.rol.length ? persona.rol : ['estudiante'],
      carrera: persona.carrera ?? null,
      ciclo: persona.ciclo ?? null,
      fotoUrl: persona.fotoUrl ?? null,
      celular: persona.celular ?? null,
      estado: persona.estado || 'activo',
    });
    procesados += 1;
  }

  console.log(`[migrate-usuarios] ${procesados} usuarios migrados (${tutores.length} tutores, ${estudiantes.length} estudiantes).`);
}

if (esEjecucionDirecta(import.meta.url)) {
  ejecutarStandalone(migrateUsuarios);
}
