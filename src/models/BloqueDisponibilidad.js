import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

/**
 * Modelo Sequelize para la entidad BloqueDisponibilidad (HU-2 / leído por HU-3 y HU-4).
 * Soporta bloques recurrentes por día y excepciones puntuales por fecha.
 */
const BloqueDisponibilidad = sequelize.define(
  'BloqueDisponibilidad',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    tutorId: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    tipo: {
      type: DataTypes.ENUM('recurrente', 'excepcion'),
      allowNull: false,
      defaultValue: 'recurrente',
    },
    dia: {
      type: DataTypes.ENUM(
        'lunes',
        'martes',
        'miercoles',
        'jueves',
        'viernes',
        'sabado',
        'domingo'
      ),
      allowNull: true,
    },
    horaInicio: {
      type: DataTypes.STRING(5),
      allowNull: false,
    },
    horaFin: {
      type: DataTypes.STRING(5),
      allowNull: false,
    },
    fecha: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    estado: {
      type: DataTypes.ENUM('libre', 'ocupado', 'no-disponible'),
      allowNull: false,
      defaultValue: 'libre',
    },
  },
  {
    tableName: 'bloques_disponibilidad',
    timestamps: true,
  }
);

export default BloqueDisponibilidad;
