import 'dotenv/config';
import { PerfilTutor } from '../models/relaciones.js';
import {
  ejecutarStandalone,
  esEjecucionDirecta,
  leerSemillaJSON,
} from './seedHelper.js';

/**
 * Migra los perfiles de tutor desde tutores.json hacia la tabla `perfiles_tutor`.
 */
export async function migratePerfilesTutor() {
  const tutores = leerSemillaJSON('tutores.json');
  let procesados = 0;

  for (const tutor of tutores) {
    const perfil = tutor.perfilTutor;
    if (!perfil) continue;

    const datos = {
      tutorId: tutor.id,
      activo: perfil.activo ?? true,
      biografia: perfil.biografia ?? '',
      modalidad: perfil.modalidad ?? 'remota',
      sedePreferencia: perfil.sedePreferencia ?? null,
      promedio: Number(perfil.promedio ?? 0),
      totalResenas: Number(perfil.totalResenas ?? 0),
      publicadoDesde: perfil.publicadoDesde ?? null,
      fotoUrl: perfil.fotoUrl ?? tutor.fotoUrl ?? null,
    };

    const existente = await PerfilTutor.findOne({ where: { tutorId: tutor.id } });
    if (existente) {
      await existente.update(datos);
    } else {
      await PerfilTutor.create(datos);
    }
    procesados += 1;
  }

  console.log(`[migrate-perfiles-tutor] ${procesados} perfiles de tutor migrados.`);
}

if (esEjecucionDirecta(import.meta.url)) {
  ejecutarStandalone(migratePerfilesTutor);
}
