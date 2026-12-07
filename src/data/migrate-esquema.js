import { DataTypes, QueryTypes } from 'sequelize';
import { sequelize, Sesion, TrazabilidadSesion } from '../models/relaciones.js';

const camposSesion = [
  'id', 'cursoCodigo', 'cursoNombre', 'tema', 'fecha', 'horaInicio', 'horaFin',
  'modalidad', 'enlaceSesion', 'motivoRechazo', 'horarioAlternativo', 'canceladaPor',
];

async function ampliarSesiones(interfaz, anteriores, opciones) {
  for (const campo of camposSesion) {
    if (Object.hasOwn(anteriores, campo)) continue;
    const { type, autoIncrement, unique } = Sesion.getAttributes()[campo];
    // Las filas de HU-6 anteriores a la agenda pueden carecer de horario.
    await interfaz.addColumn('sesiones', campo, {
      type, autoIncrement, unique, allowNull: campo !== 'id',
    }, opciones);
  }
  for (const campo of ['horaInicio', 'horaFin']) {
    if (anteriores[campo]?.type.startsWith('TIME')) {
      await sequelize.query(
        'ALTER TABLE "sesiones" ALTER COLUMN "' + campo + '" TYPE VARCHAR(5) USING LEFT("' + campo + '"::text, 5)',
        opciones,
      );
    }
  }
  if (!anteriores.cursoCodigo || !anteriores.cursoNombre) {
    await sequelize.query(`
      UPDATE "sesiones"
      SET "cursoCodigo" = COALESCE("cursoCodigo", "curso"->>'codigo'),
          "cursoNombre" = COALESCE("cursoNombre", "curso"->>'nombre')
      WHERE "cursoCodigo" IS NULL OR "cursoNombre" IS NULL
    `, opciones);
  }
  if (!anteriores.id) {
    // Los códigos legados pueden llevar un número mayor que el nuevo id.
    await sequelize.query(`
      WITH tope AS (
        SELECT GREATEST(COALESCE(MAX(id), 0), COALESCE(MAX(
          CASE WHEN codigo ~ '^TU-[0-9]{4}-[0-9]{1,9}$' THEN split_part(codigo, '-', 3)::integer END
        ), 0)) AS valor
        FROM sesiones
      )
      SELECT setval(pg_get_serial_sequence('sesiones', 'id'), GREATEST(valor, 1), valor > 0)
      FROM tope
    `, opciones);
  }
}

async function ampliarCierres(interfaz, anteriores, opciones) {
  const columnas = {
    duracionRealMin: DataTypes.INTEGER,
    notas: DataTypes.TEXT,
    temasPendientes: DataTypes.TEXT,
  };
  for (const [campo, type] of Object.entries(columnas)) {
    if (!Object.hasOwn(anteriores, campo)) await interfaz.addColumn('cierres_sesion', campo, { type }, opciones);
  }
  for (const campo of ['asistenciaEstudiante', 'asistenciaTutor']) {
    if (!anteriores[campo].allowNull) {
      await interfaz.changeColumn('cierres_sesion', campo, { type: DataTypes.BOOLEAN, allowNull: true }, opciones);
    }
  }
}

async function copiarTrazabilidadAnterior(transaction) {
  const sesiones = await sequelize.query(
    "SELECT id, trazabilidad FROM sesiones WHERE jsonb_typeof(trazabilidad) = 'array' AND trazabilidad <> '[]'::jsonb",
    { type: QueryTypes.SELECT, transaction },
  );

  for (const { id, trazabilidad } of sesiones) {
    for (const registro of trazabilidad) {
      if (typeof registro?.fecha !== 'string' || typeof registro.evento !== 'string' || typeof registro.actor !== 'string') continue;
      const conZona = /(?:Z|[+-]\d{2}:\d{2})$/i.test(registro.fecha);
      const fecha = new Date(conZona ? registro.fecha : registro.fecha + '-05:00');
      if (!Number.isFinite(fecha.getTime())) continue;
      await TrazabilidadSesion.findOrCreate({
        where: { sesionId: id, fecha, evento: registro.evento.slice(0, 120), actor: registro.actor.slice(0, 120) },
        defaults: { detalle: registro.detalle ?? null },
        transaction,
      });
    }
  }
}

async function ampliarUsuarios(interfaz, anteriores, opciones) {
  if (!Object.hasOwn(anteriores, 'tokenVersion')) {
    await interfaz.addColumn('usuarios', 'tokenVersion', {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    }, opciones);
  }
}

export default function migrarEsquema() {
  const interfaz = sequelize.getQueryInterface();
  return sequelize.transaction(async (transaction) => {
    const opciones = { transaction };
    await sequelize.query('SELECT pg_advisory_xact_lock(2605, 5)', opciones);
    const tablas = await interfaz.showAllTables(opciones);
    const usuarios = tablas.includes('usuarios') ? await interfaz.describeTable('usuarios', opciones) : null;
    if (usuarios) await ampliarUsuarios(interfaz, usuarios, opciones);
    const sesiones = tablas.includes('sesiones') ? await interfaz.describeTable('sesiones', opciones) : null;
    if (sesiones) await ampliarSesiones(interfaz, sesiones, opciones);
    if (tablas.includes('cierres_sesion')) {
      await ampliarCierres(interfaz, await interfaz.describeTable('cierres_sesion', opciones), opciones);
    }
    const faltantes = Object.values(sequelize.models).filter(
      (modelo) => !tablas.includes(modelo.getTableName())
    );
    // La FK de trazabilidad requiere que el id compartido exista antes de crear tablas.
    if (faltantes.length > 0) {
      await sequelize.sync({ alter: false, transaction });
    }
    if (sesiones?.trazabilidad) await copiarTrazabilidadAnterior(transaction);
  });
}
