import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const InvitacionCoordinador = sequelize.define(
  'InvitacionCoordinador',
  {
    id: {
      type: DataTypes.STRING(50),
      primaryKey: true
    },
    correo: {
      type: DataTypes.STRING(150),
      allowNull: false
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
    tableName: 'invitaciones_coordinador',
    timestamps: true
  }
);

export default InvitacionCoordinador;
