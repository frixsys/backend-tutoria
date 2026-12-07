import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const MaterialSesion = sequelize.define('MaterialSesion', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  sesionCodigo: { type: DataTypes.STRING(50), allowNull: false },
  titulo: { type: DataTypes.STRING(120), allowNull: false },
  url: { type: DataTypes.STRING(2048), allowNull: false },
  descripcion: { type: DataTypes.STRING(500), allowNull: false, defaultValue: '' },
}, {
  tableName: 'materiales_sesion',
  timestamps: true,
  indexes: [{ fields: ['sesionCodigo'] }],
});

export default MaterialSesion;
