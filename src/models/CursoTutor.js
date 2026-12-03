import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

/**
 * Modelo Sequelize para los cursos que enseña cada tutor (HU-2 / leído por HU-3).
 * Normalizado desde PerfilTutor.cursos en el contrato JSON.
 */
const CursoTutor = sequelize.define(
  'CursoTutor',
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
    codigo: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    nombre: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    nivel: {
      type: DataTypes.ENUM('basico', 'intermedio', 'avanzado'),
      allowNull: false,
      defaultValue: 'intermedio',
    },
    experiencia: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: '',
    },
  },
  {
    tableName: 'cursos_tutor',
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['tutorId', 'codigo'],
      },
    ],
  }
);

export default CursoTutor;
