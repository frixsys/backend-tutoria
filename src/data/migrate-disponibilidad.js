import 'dotenv/config';
import { BloqueDisponibilidad } from '../models/relaciones.js';
import {
  ejecutarStandalone,
  esEjecucionDirecta,
  leerSemillaJSON,
} from './seedHelper.js';

/**
 * Migra los bloques de disponibilidad recurrente y excepciones hacia `bloques_disponibilidad`.
 */
export async function migrateDisponibilidad() {
  const tutores = leerSemillaJSON('tutores.json');
  let procesados = 0;

  for (const tutor of tutores) {
    const bloques = tutor.disponibilidad ?? [];

    for (const bloque of bloques) {
      const tutorId = bloque.tutorId || tutor.id;
      const datos = {
        tutorId,
        tipo: bloque.tipo ?? 'recurrente',
        dia: bloque.dia ?? null,
        horaInicio: bloque.horaInicio,
        horaFin: bloque.horaFin,
        fecha: bloque.fecha ?? null,
        estado: bloque.estado ?? 'libre',
      };

      const existente = await BloqueDisponibilidad.findOne({
        where: {
          tutorId,
          tipo: datos.tipo,
          dia: datos.dia,
          horaInicio: datos.horaInicio,
          horaFin: datos.horaFin,
          fecha: datos.fecha,
        },
      });

      if (existente) {
        await existente.update({ estado: datos.estado });
      } else {
        await BloqueDisponibilidad.create(datos);
      }
      procesados += 1;
    }
  }

  console.log(`[migrate-disponibilidad] ${procesados} bloques de disponibilidad migrados.`);
}

if (esEjecucionDirecta(import.meta.url)) {
  ejecutarStandalone(migrateDisponibilidad);
}
