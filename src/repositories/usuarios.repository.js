
import Usuario from '../models/Usuario.js';
import RepositoryBase from './RepositoryBase.js';

class UsuariosRepository extends RepositoryBase {

  // Busca un usuario por su correo institucional.
  buscarPorCorreo(correo) {
    return this.findOneWhere({ correo });
  }

  // Obtiene los datos del usuario sin mostrar su contraseña.
  obtenerDatosUsuario(id) {
    return this.findOne(id, {
      attributes: {
        exclude: ['passwordHash']
      }
    });
  }

}

export default new UsuariosRepository(Usuario);
