import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

/**
 * Sesión de tutoría (HU-4, usada también por HU-5 y HU-6).
 *  - `codigo` (TU-2026-0184) es la clave primaria: cierres_sesion y valoraciones la referencian.
 *  - `id` es un número autoincremental único (HU-4 genera el código a partir de él).
 *  - `curso` (JSONB { codigo, nombre }) lo usa HU-6; se completa solo desde cursoCodigo/cursoNombre.
 */
const Sesion = sequelize.define('Sesion', {
  codigo: { type: DataTypes.STRING(50), primaryKey: true },
  id: { type: DataTypes.INTEGER, autoIncrement: true, unique: true, allowNull: false },
  tutorId: { type: DataTypes.STRING(50), allowNull: false },
  estudianteId: { type: DataTypes.STRING(50), allowNull: false },
  cursoCodigo: { type: DataTypes.STRING(20), allowNull: false },
  cursoNombre: { type: DataTypes.STRING(150), allowNull: false },
  curso: { type: DataTypes.JSONB, allowNull: false },
  tema: { type: DataTypes.TEXT, allowNull: false },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  horaInicio: { type: DataTypes.STRING(5), allowNull: false },
  horaFin: { type: DataTypes.STRING(5), allowNull: false },
  modalidad: { type: DataTypes.STRING(20), allowNull: false },
  enlaceSesion: { type: DataTypes.STRING(500), allowNull: true },
  estado: { type: DataTypes.STRING(30), allowNull: false },
  motivoRechazo: { type: DataTypes.TEXT, allowNull: true },
  horarioAlternativo: { type: DataTypes.JSONB, allowNull: true },
  canceladaPor: { type: DataTypes.STRING(20), allowNull: true },
}, {
  tableName: 'sesiones',
  timestamps: true,
  indexes: [
    { fields: ['tutorId', 'fecha'] },
    { fields: ['estudianteId', 'fecha'] },
    { fields: ['estado'] },
  ],
  hooks: {
    beforeValidate(sesion) {
      if (sesion.cursoCodigo && sesion.cursoNombre) {
        sesion.curso = { codigo: sesion.cursoCodigo, nombre: sesion.cursoNombre };
      }
    },
  },
});

export default Sesion;
