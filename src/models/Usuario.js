import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

/**
 * Modelo Sequelize para la entidad Usuario (HU-1 / compartido).
 * Conserva los nombres de atributos del contrato en planificacion.md §10.2.
 */
const Usuario = sequelize.define(
  'Usuario',
  {
    id: {
      type: DataTypes.STRING(50),
      primaryKey: true,
      allowNull: false,
    },
    nombres: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    apellidos: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    correo: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
    },
    passwordHash: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    rol: {
      type: DataTypes.ARRAY(DataTypes.STRING(30)),
      allowNull: false,
      defaultValue: ['estudiante'],
    },
    carrera: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    ciclo: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    fotoUrl: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    celular: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    estado: {
      type: DataTypes.ENUM('activo', 'bloqueado', 'suspendido'),
      allowNull: false,
      defaultValue: 'activo',
    },
    tokenVersion: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    tableName: 'usuarios',
    timestamps: true,
  }
);

export default Usuario;
