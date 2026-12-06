import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Sesion = sequelize.define('Sesion', {
  codigo: { type: DataTypes.STRING(50), primaryKey: true },
  tutorId: { type: DataTypes.STRING(50), allowNull: false },
  estudianteId: { type: DataTypes.STRING(50), allowNull: false },
  curso: { type: DataTypes.JSONB, allowNull: false },
  estado: { type: DataTypes.STRING(30), allowNull: false },
  // Las sesiones previas a esta migración pueden carecer de horario.
  fecha: { type: DataTypes.DATEONLY },
  horaInicio: { type: DataTypes.TIME },
  horaFin: { type: DataTypes.TIME },
  tema: { type: DataTypes.TEXT },
  modalidad: { type: DataTypes.STRING(30) },
  trazabilidad: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
}, { tableName: 'sesiones', timestamps: true });

export default Sesion;
