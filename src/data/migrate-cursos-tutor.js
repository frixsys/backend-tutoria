import 'dotenv/config';
import { CursoTutor } from '../models/relaciones.js';
import {
  ejecutarStandalone,
  esEjecucionDirecta,
  leerSemillaJSON,
} from './seedHelper.js';

/**
 * Migra los cursos que enseña cada tutor hacia la tabla `cursos_tutor`.
 */
export async function migrateCursosTutor() {
  const tutores = leerSemillaJSON('tutores.json');
  let procesados = 0;

  for (const tutor of tutores) {
    const cursos = tutor.perfilTutor?.cursos ?? [];

    for (const curso of cursos) {
      const datos = {
        tutorId: tutor.id,
        codigo: curso.codigo,
        nombre: curso.nombre,
        nivel: curso.nivel ?? 'intermedio',
        experiencia: curso.experiencia ?? '',
      };

      const existente = await CursoTutor.findOne({
        where: { tutorId: tutor.id, codigo: curso.codigo },
      });

      if (existente) {
        await existente.update(datos);
      } else {
        await CursoTutor.create(datos);
      }
      procesados += 1;
    }
  }

  console.log(`[migrate-cursos-tutor] ${procesados} cursos de tutor migrados.`);
}

if (esEjecucionDirecta(import.meta.url)) {
  ejecutarStandalone(migrateCursosTutor);
}
