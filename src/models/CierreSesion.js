import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const CierreSesion = sequelize.define('CierreSesion', {
  sesionCodigo: { type: DataTypes.STRING(50), primaryKey: true },
  asistenciaEstudiante: { type: DataTypes.BOOLEAN, allowNull: false },
  asistenciaTutor: { type: DataTypes.BOOLEAN, allowNull: false },
  finalizado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  estadoFinal: { type: DataTypes.STRING(30) },
  cerradoEn: { type: DataTypes.DATE },
}, { tableName: 'cierres_sesion', timestamps: true });

export default CierreSesion;
