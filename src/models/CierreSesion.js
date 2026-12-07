import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const CierreSesion = sequelize.define('CierreSesion', {
  sesionCodigo: { type: DataTypes.STRING(50), primaryKey: true },
  asistenciaEstudiante: { type: DataTypes.BOOLEAN },
  asistenciaTutor: { type: DataTypes.BOOLEAN },
  duracionRealMin: { type: DataTypes.INTEGER },
  notas: { type: DataTypes.TEXT },
  temasPendientes: { type: DataTypes.TEXT },
  finalizado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  estadoFinal: { type: DataTypes.STRING(30) },
  cerradoEn: { type: DataTypes.DATE },
}, { tableName: 'cierres_sesion', timestamps: true });

export default CierreSesion;
