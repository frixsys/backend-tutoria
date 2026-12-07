import bcrypt from 'bcrypt';
import { randomUUID, createHash } from 'node:crypto';

import invitacionesRepository from '../repositories/invitaciones.repository.js';
import errorHttp from '../utils/errorHttp.js';

async function registrar(datos = {}) {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    throw errorHttp(400, 'Se requiere un objeto JSON.');
  }

  const correo = typeof datos.correo === 'string'
    ? datos.correo.trim().toLowerCase()
    : '';
  const nombres = typeof datos.nombres === 'string' ? datos.nombres.trim() : '';
  const apellidos = typeof datos.apellidos === 'string' ? datos.apellidos.trim() : '';

  const { token, contrasena, confirmacion } = datos;

  if (
    !/^[^\s@]+@ulima\.edu\.pe$/.test(correo) ||
    correo.length > 150
  ) {
    throw errorHttp(400, 'Utiliza un correo institucional @ulima.edu.pe.');
  }

  if (
    nombres.length < 2 ||
    nombres.length > 100 ||
    apellidos.length < 2 ||
    apellidos.length > 100
  ) {
    throw errorHttp(400, 'Los nombres y apellidos no son validos.');
  }

  if (
    typeof contrasena !== 'string' ||
    contrasena.length < 8 ||
    Buffer.byteLength(contrasena, 'utf8') > 72
  ) {
    throw errorHttp(
      400,
      'La contrasena debe tener al menos 8 caracteres y un maximo de 72 bytes.'
    );
  }

  if (contrasena !== confirmacion) {
    throw errorHttp(400, 'Las contrasenas no coinciden.');
  }

  if (
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    throw errorHttp(400, 'Token de invitacion invalido.');
  }

  const tokenHash = createHash('sha256')
    .update(token)
    .digest('hex');

  const passwordHash = await bcrypt.hash(contrasena, 10);

  try {
    const usuario = await invitacionesRepository.registrarCoordinador(
      tokenHash,
      {
        id: `usr-${randomUUID()}`,
        nombres,
        apellidos,
        correo,
        passwordHash,
      }
    );

    const resultado = usuario.get({ plain: true });
    delete resultado.passwordHash;
    delete resultado.tokenVersion;

    return resultado;
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      throw errorHttp(409, 'El correo ya esta registrado.');
    }

    throw error;
  }
}

export default {
  registrar,
};
