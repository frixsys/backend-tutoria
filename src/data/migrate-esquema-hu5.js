import { DataTypes } from 'sequelize';
import { sequelize } from '../models/relaciones.js';

// sync crea las tablas nuevas. Esta migración conserva las filas existentes.
export default function migrarEsquemaHu5() {
  const interfaz = sequelize.getQueryInterface();
  return sequelize.transaction(async (transaction) => {
    const opciones = { transaction };
    await sequelize.query('SELECT pg_advisory_xact_lock(2605, 5)', opciones);
    const tablas = {
      sesiones: {
        fecha: DataTypes.DATEONLY,
        horaInicio: DataTypes.TIME,
        horaFin: DataTypes.TIME,
        tema: DataTypes.TEXT,
        modalidad: DataTypes.STRING(30),
        trazabilidad: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      },
      cierres_sesion: {
        duracionRealMin: DataTypes.INTEGER,
        notas: DataTypes.TEXT,
        temasPendientes: DataTypes.TEXT,
      },
    };

    for (const [tabla, columnas] of Object.entries(tablas)) {
      const existentes = await interfaz.describeTable(tabla, opciones);
      for (const [nombre, definicion] of Object.entries(columnas)) {
        if (!Object.hasOwn(existentes, nombre)) {
          await interfaz.addColumn(tabla, nombre, definicion, opciones);
        }
      }
      if (tabla === 'cierres_sesion') {
        for (const campo of ['asistenciaEstudiante', 'asistenciaTutor']) {
          if (!existentes[campo].allowNull) {
            await interfaz.changeColumn(tabla, campo, { type: DataTypes.BOOLEAN, allowNull: true }, opciones);
          }
        }
      }
    }
  });
}
