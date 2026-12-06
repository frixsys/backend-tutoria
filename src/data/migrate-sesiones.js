import 'dotenv/config';
import sequelize from '../config/database.js';
import { Sesion, TrazabilidadSesion } from '../models/relaciones.js';
import { ejecutarStandalone, esEjecucionDirecta, leerSemillaJSON } from './seedHelper.js';
import { diasEntre, fechaLima, sumarDias } from '../services/reglasSesion.js';

// Las sesiones semilla del frontend están armadas alrededor del 12/09/2026.
const FECHA_ANCLA = '2026-09-12';

/**
 * Migra las sesiones de ejemplo (sesiones.json) y su trazabilidad hacia `sesiones` y
 * `trazabilidad_sesion` (HU-4). Debe correr después de migrate-usuarios, porque cada
 * sesión referencia a un tutor y a un estudiante.
 *
 * Igual que la demo del frontend, corre las fechas hacia hoy para que las sesiones
 * "próximas" lo sigan siendo. Se desplaza en semanas completas, así cada sesión conserva
 * su día de la semana (lunes sigue siendo lunes). Con `--sin-desplazar` se dejan las
 * fechas originales:  node src/data/migrate-sesiones.js --sin-desplazar
 *
 * Es repetible: volver a ejecutarlo restablece las sesiones semilla a su estado inicial
 * y conserva las que se crearon desde la API (códigos mayores).
 */
export async function migrateSesiones() {
    const sesiones = leerSemillaJSON('sesiones.json');

    const dias = process.argv.includes('--sin-desplazar') ? 0 : diasEntre(FECHA_ANCLA, fechaLima());
    const desplazamiento = Math.floor(dias / 7) * 7;
    const mover = (fecha) => (desplazamiento === 0 ? fecha : sumarDias(fecha, desplazamiento));

    // "2026-09-10T19:42:00" (hora de Lima, sin zona) → instante real, con el mismo desplazamiento
    const aInstante = (fechaHora) => {
        const [fecha, hora] = fechaHora.split('T');
        return new Date(`${mover(fecha)}T${hora}-05:00`);
    };

    let procesadas = 0;

    for (const sesion of sesiones) {
        const numero = Number(sesion.codigo.split('-')[2]);
        const alternativo = sesion.horarioAlternativo
            ? {
                ...sesion.horarioAlternativo,
                fecha: mover(sesion.horarioAlternativo.fecha),
                mensaje: sesion.horarioAlternativo.mensaje ?? '',
            }
            : null;

        const datos = {
            codigo: sesion.codigo,
            tutorId: sesion.tutorId,
            estudianteId: sesion.estudianteId,
            cursoCodigo: sesion.curso.codigo,
            cursoNombre: sesion.curso.nombre,
            tema: sesion.tema,
            fecha: mover(sesion.fecha),
            horaInicio: sesion.horaInicio,
            horaFin: sesion.horaFin,
            modalidad: sesion.modalidad,
            enlaceSesion: sesion.enlaceSesion ?? null,
            estado: sesion.estado,
            motivoRechazo: sesion.motivoRechazo ?? null,
            horarioAlternativo: alternativo,
            canceladaPor: sesion.canceladaPor ?? null,
        };

        const existente = await Sesion.findOne({ where: { codigo: sesion.codigo } });
        if (existente) {
            await existente.update(datos);
        } else {
            await Sesion.create({ id: numero, ...datos });
        }

        const id = existente ? existente.id : numero;
        await TrazabilidadSesion.destroy({ where: { sesionId: id } });
        await TrazabilidadSesion.bulkCreate(
            sesion.trazabilidad.map((evento) => ({
                sesionId: id,
                fecha: aInstante(evento.fecha),
                evento: evento.evento,
                actor: evento.actor,
                detalle: evento.detalle ?? null,
            }))
        );
        procesadas += 1;
    }

    // Las filas se insertaron con id explícito: se adelanta la secuencia para que la próxima
    // sesión creada desde la API reciba el siguiente número libre y no choque con el seed.
    await sequelize.query(
        "SELECT setval(pg_get_serial_sequence('sesiones', 'id'), (SELECT COALESCE(MAX(id), 1) FROM sesiones))"
    );

    const detalle = desplazamiento === 0 ? 'fechas originales' : `fechas desplazadas ${desplazamiento} días`;
    console.log(`[migrate-sesiones] ${procesadas} sesiones migradas (${detalle}).`);
}

if (esEjecucionDirecta(import.meta.url)) {
    ejecutarStandalone(migrateSesiones);
}
