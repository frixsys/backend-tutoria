import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Valoracion = sequelize.define('Valoracion', {
  sesionCodigo: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  autorId: { type: DataTypes.STRING(50), allowNull: false },
  puntaje: { type: DataTypes.SMALLINT, allowNull: false, validate: { min: 1, max: 5 } },
  aspectos: { type: DataTypes.JSONB, allowNull: false },
  comentario: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
  editableHasta: { type: DataTypes.DATE, allowNull: false },
}, {
  tableName: 'valoraciones',
  timestamps: true,
  indexes: [{ fields: ['autorId'] }],
});

export default Valoracion;
