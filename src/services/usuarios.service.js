import bcrypt from 'bcrypt';

import repository from '../repositories/usuarios.repository.js';
import errorHttp from '../utils/errorHttp.js';
import {
  validarEdicionCuenta,
  validarCambioContrasena,
} from '../utils/validacionesUsuario.js';

// Devuelve los datos del usuario sin su contraseña ni metadatos de sesión.
function usuarioPublico(usuario) {
  const datos = usuario.get({ plain: true });
  delete datos.passwordHash;
  delete datos.tokenVersion;
  return datos;
}

// Comprueba si existen errores de validación.
function comprobarValidaciones(errores) {
  if (Object.keys(errores).length > 0) {
    const error = errorHttp(400, 'Datos invalidos.');
    error.detalles = errores;
    throw error;
  }
}

// Consulta los datos de mi cuenta.
async function obtenerCuenta(id) {
  const usuario = await repository.obtenerDatosUsuario(id);

  if (!usuario) {
    throw errorHttp(404, 'Usuario no encontrado.');
  }

  return usuarioPublico(usuario);
}

// Actualiza los datos personales del usuario.
async function actualizarCuenta(id, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw errorHttp(400, 'Se requiere un objeto JSON.');
  }

  const camposPermitidos = [
    'nombres',
    'apellidos',
    'carrera',
    'ciclo',
    'celular',
    'fotoUrl',
  ];

  if (Object.keys(body).some((campo) => !camposPermitidos.includes(campo))) {
    throw errorHttp(400, 'Existen campos no permitidos.');
  }

  comprobarValidaciones(validarEdicionCuenta(body));

  const datos = {};

  for (const campo of camposPermitidos) {
    if (body[campo] !== undefined) {
      if (campo === 'ciclo') {
        datos[campo] = Number(body[campo]);
      } else {
        datos[campo] = typeof body[campo] === 'string'
          ? body[campo].trim()
          : body[campo];
      }
    }
  }

  if (Object.keys(datos).length === 0) {
    throw errorHttp(400, 'Indica al menos un campo para actualizar.');
  }

  const usuario = await repository.update(id, datos);

  if (!usuario) {
    throw errorHttp(404, 'Usuario no encontrado.');
  }

  return usuarioPublico(usuario);
}

// Cambia la contraseña del usuario e invalida tokens previos.
async function cambiarContrasena(id, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw errorHttp(400, 'Se requiere un objeto JSON.');
  }

  comprobarValidaciones(validarCambioContrasena(body));

  const usuario = await repository.findOne(id);

  if (!usuario) {
    throw errorHttp(404, 'Usuario no encontrado.');
  }

  if (!usuario.passwordHash) {
    throw errorHttp(400, 'La cuenta no tiene una contraseña configurada.');
  }

  const coincide = await bcrypt.compare(
    body.actual,
    usuario.passwordHash
  );

  if (!coincide) {
    throw errorHttp(400, 'La contraseña actual es incorrecta.');
  }

  if (body.actual === body.nueva) {
    throw errorHttp(400, 'La nueva contraseña debe ser diferente.');
  }

  const passwordHash = await bcrypt.hash(body.nueva, 10);

  const actualizado = await repository.update(id, {
    passwordHash,
    tokenVersion: (usuario.tokenVersion ?? 0) + 1,
  });

  if (!actualizado) {
    throw errorHttp(404, 'Usuario no encontrado.');
  }

  return {
    mensaje: 'Contraseña actualizada correctamente.',
  };
}

export default {
  obtenerCuenta,
  actualizarCuenta,
  cambiarContrasena,
};
