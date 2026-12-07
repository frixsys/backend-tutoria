import bcrypt from 'bcrypt';
import {
  randomBytes,
  randomUUID,
  createHash,
} from 'node:crypto';

import usuariosRepository from '../repositories/usuarios.repository.js';
import recuperacionRepository from '../repositories/recuperacion.repository.js';
import errorHttp from '../utils/errorHttp.js';
import {
  normalizarCorreo,
  correoInstitucionalValido,
  contrasenaValida,
} from '../utils/validacionesUsuario.js';

function generarHash(token) {
  return createHash('sha256')
    .update(token)
    .digest('hex');
}

function exigirObjeto(datos) {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    throw errorHttp(400, 'Se requiere un objeto JSON.');
  }
  return datos;
}

// Solicita la recuperación de contraseña.
async function solicitar(datos = {}) {
  const payload = exigirObjeto(datos);
  const correo = normalizarCorreo(payload.correo);

  if (!correoInstitucionalValido(correo)) {
    throw errorHttp(400, 'Correo institucional invalido.');
  }

  const usuario = await usuariosRepository.buscarPorCorreo(correo);

  if (usuario && usuario.estado === 'activo') {
    const token = randomBytes(32).toString('hex');

    await recuperacionRepository.registrarSolicitud({
      id: randomUUID(),
      usuarioId: usuario.id,
      tokenHash: generarHash(token),
      expiraEn: new Date(Date.now() + 15 * 60 * 1000),
      utilizado: false,
    });

    // Simulación exclusiva del entorno local.
    if (
      process.env.NODE_ENV !== 'production' &&
      process.env.SIMULAR_CORREO === 'true'
    ) {
      console.log('Enlace de recuperacion (solo pruebas locales):');
      console.log(
        `http://localhost:5173/restablecer-contrasena?token=${token}`
      );
    }
  }

  // Respuesta genérica para proteger las cuentas.
  return {
    mensaje:
      'Si el correo esta registrado, se ha generado una solicitud de recuperacion.',
  };
}

// Restablece la contraseña.
async function restablecer(datos = {}) {
  const { token, nueva, confirmacion } = exigirObjeto(datos);

  if (
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    throw errorHttp(400, 'Token invalido.');
  }

  if (!contrasenaValida(nueva)) {
    throw errorHttp(
      400,
      'Usa al menos 8 caracteres y un maximo de 72 bytes.'
    );
  }

  if (nueva !== confirmacion) {
    throw errorHttp(400, 'Las contrasenas no coinciden.');
  }

  const passwordHash = await bcrypt.hash(nueva, 10);

  const actualizado = await recuperacionRepository.restablecer(
    generarHash(token),
    passwordHash
  );

  if (!actualizado) {
    throw errorHttp(
      400,
      'El enlace es invalido, ha vencido o ya fue utilizado.'
    );
  }

  return {
    mensaje: 'Contrasena restablecida correctamente.',
  };
}

export default {
  solicitar,
  restablecer,
};
