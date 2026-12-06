
import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';
import Usuario from './Usuario.js';

const RecuperacionContrasena = sequelize.define(
  'RecuperacionContrasena',
  {
    id: {
      type: DataTypes.STRING(50),
      primaryKey: true
    },

    usuarioId: {
      type: DataTypes.STRING(50),
      allowNull: false,
      references: {
        model: Usuario,
        key: 'id'
      },
      onDelete: 'CASCADE'
    },

    tokenHash: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true
    },

    expiraEn: {
      type: DataTypes.DATE,
      allowNull: false
    },

    utilizado: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false
    }
  },
  {
    tableName: 'recuperaciones_contrasena',
    timestamps: true
  }
);

export default RecuperacionContrasena;
