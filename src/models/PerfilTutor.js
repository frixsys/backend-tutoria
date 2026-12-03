import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

/**
 * Modelo Sequelize para la entidad PerfilTutor (HU-2 / leído por HU-3).
 * Mantiene relación 1:1 con Usuario mediante tutorId.
 */
const PerfilTutor = sequelize.define(
  'PerfilTutor',
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    tutorId: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    activo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    biografia: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: '',
    },
    modalidad: {
      type: DataTypes.ENUM('presencial', 'remota', 'ambas'),
      allowNull: false,
      defaultValue: 'remota',
    },
    sedePreferencia: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    promedio: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0,
    },
    totalResenas: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    publicadoDesde: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    fotoUrl: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    tableName: 'perfiles_tutor',
    timestamps: true,
  }
);

export default PerfilTutor;
