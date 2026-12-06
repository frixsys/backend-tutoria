import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

/**
 * Modelo Sequelize para la trazabilidad de una sesión (HU-4).
 * Cada fila es un evento: qué pasó, cuándo y quién lo hizo.
 * HU-5 puede agregar sus propios eventos (por ejemplo, el cierre) en esta misma tabla.
 */
const TrazabilidadSesion = sequelize.define(
    'TrazabilidadSesion',
    {
        id: {
            type: DataTypes.INTEGER,
            autoIncrement: true,
            primaryKey: true,
        },
        sesionId: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },
        fecha: {
            type: DataTypes.DATE,
            allowNull: false,
        },
        evento: {
            type: DataTypes.STRING(120),
            allowNull: false,
        },
        actor: {
            type: DataTypes.STRING(120),
            allowNull: false,
        },
        detalle: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
    },
    {
        tableName: 'trazabilidad_sesion',
        timestamps: false,
        indexes: [{ fields: ['sesionId'] }],
    }
);

export default TrazabilidadSesion;
