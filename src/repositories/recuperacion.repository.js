
import { Op } from 'sequelize';

import RepositoryBase from './RepositoryBase.js';
import RecuperacionContrasena from '../models/RecuperacionContrasena.js';
import Usuario from '../models/Usuario.js';
import sequelize from '../config/database.js';

class RecuperacionRepository extends RepositoryBase {

  // Registra una solicitud de recuperacion.
  async registrarSolicitud(datos) {
    return this.create(datos);
  }

  // Utiliza el token y actualiza la contrasena.
  async restablecer(tokenHash, passwordHash) {

    return sequelize.transaction(async transaction => {

      const solicitud = await this.findOneWhere(
        {
          tokenHash,
          utilizado: false,
          expiraEn: {
            [Op.gt]: new Date()
          }
        },
        {
          transaction,
          lock: transaction.LOCK.UPDATE
        }
      );

      if (!solicitud) return false;

      const usuario = await Usuario.findByPk(
        solicitud.usuarioId,
        {
          transaction,
          lock: transaction.LOCK.UPDATE
        }
      );

      if (!usuario || usuario.estado !== 'activo') {
        return false;
      }

      await usuario.update(
        { passwordHash },
        { transaction }
      );

      // Invalida las solicitudes anteriores del usuario.
      await this.modelo.update(
        { utilizado: true },
        {
          where: {
            usuarioId: usuario.id,
            utilizado: false
          },
          transaction
        }
      );

      return true;

    });
  }
}

export default new RecuperacionRepository(
  RecuperacionContrasena
);
