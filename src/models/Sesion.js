import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Sesion = sequelize.define('Sesion', {
  codigo: { type: DataTypes.STRING(50), primaryKey: true },
  tutorId: { type: DataTypes.STRING(50), allowNull: false },
  estudianteId: { type: DataTypes.STRING(50), allowNull: false },
  curso: { type: DataTypes.JSONB, allowNull: false },
  estado: { type: DataTypes.STRING(30), allowNull: false },
}, { tableName: 'sesiones', timestamps: true });

export default Sesion;
