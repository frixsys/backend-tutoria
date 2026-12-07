import { Op } from 'sequelize';
import RepositoryBase from './RepositoryBase.js';
import InvitacionCoordinador from '../models/InvitacionCoordinador.js';
import Usuario from '../models/Usuario.js';
import sequelize from '../config/database.js';
import errorHttp from '../utils/errorHttp.js';

class InvitacionesRepository extends RepositoryBase {

  async registrarCoordinador(tokenHash, datos) {

    return sequelize.transaction(async transaction => {

      const invitacion = await this.findOneWhere(
        {
          tokenHash,
          correo: datos.correo,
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

      if (!invitacion) {
        throw errorHttp(
          400,
          'La invitacion es invalida, ha vencido o ya fue utilizada.'
        );
      }

      const existente = await Usuario.findOne({
        where: { correo: datos.correo },
        transaction
      });

      if (existente) {
        throw errorHttp(409, 'El correo ya esta registrado.');
      }

      const usuario = await Usuario.create(
        {
          ...datos,
          rol: ['coordinador'],
          estado: 'activo'
        },
        { transaction }
      );

      await invitacion.update(
        { utilizado: true },
        { transaction }
      );

      return usuario;

    });
  }
}

export default new InvitacionesRepository(
  InvitacionCoordinador
);
