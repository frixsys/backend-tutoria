import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { UniqueConstraintError } from 'sequelize';

import repository from '../repositories/usuarios.repository.js';
import { Usuario } from '../models/relaciones.js';
import errorHttp from '../utils/errorHttp.js';
import {
  normalizarCorreo,
  validarIngreso,
  validarRegistro,
} from '../utils/validacionesUsuario.js';

// Devuelve los datos del usuario sin su contraseña ni metadatos internos de sesión.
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

function exigirObjeto(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw errorHttp(400, 'Se requiere un objeto JSON.');
  }
  return body;
}

// Registra un nuevo estudiante.
async function registrar(body) {
  const datos = exigirObjeto(body);
  comprobarValidaciones(validarRegistro(datos));

  const correo = normalizarCorreo(datos.correo);

  // El registro público es solo para estudiantes.
  if (!correo.endsWith('@aloe.ulima.edu.pe')) {
    const error = errorHttp(400, 'Correo institucional invalido.');
    error.detalles = {
      correo: 'Utiliza tu correo @aloe.ulima.edu.pe.',
    };
    throw error;
  }

  // Comprueba si el correo ya está registrado.
  const existente = await repository.buscarPorCorreo(correo);

  if (existente) {
    throw errorHttp(409, 'Este correo ya tiene una cuenta.');
  }

  // Protege la contraseña mediante bcrypt.
  const passwordHash = await bcrypt.hash(datos.contrasena, 10);

  try {
    const usuario = await repository.create({
      id: `usr-${randomUUID()}`,
      nombres: datos.nombres.trim(),
      apellidos: datos.apellidos.trim(),
      correo,
      passwordHash,
      carrera: datos.carrera.trim(),
      ciclo: Number(datos.ciclo),
      rol: ['estudiante'],
      estado: 'activo',
    });

    return usuarioPublico(usuario);
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw errorHttp(409, 'Este correo ya tiene una cuenta.');
    }

    throw error;
  }
}

// Inicia sesión.
async function ingresar(body) {
  const datos = exigirObjeto(body);
  comprobarValidaciones(validarIngreso(datos));

  const correo = normalizarCorreo(datos.correo);
  const usuario = await repository.buscarPorCorreo(correo);

  if (!usuario || !usuario.passwordHash) {
    throw errorHttp(401, 'Correo o contraseña incorrectos.');
  }

  const coincide = await bcrypt.compare(
    datos.contrasena,
    usuario.passwordHash
  );

  if (!coincide) {
    throw errorHttp(401, 'Correo o contraseña incorrectos.');
  }

  if (usuario.estado !== 'activo') {
    throw errorHttp(403, 'Tu cuenta no se encuentra activa.');
  }

  const secreto = process.env.JWT_SECRET;
  if (!secreto) {
    throw errorHttp(503, 'La autenticacion no esta configurada.');
  }

  const token = jwt.sign(
    {
      sub: usuario.id,
      rol: usuario.rol,
      tokenVersion: usuario.tokenVersion ?? 0,
    },
    secreto,
    {
      algorithm: 'HS256',
      expiresIn: '24h',
    }
  );

  const rol = usuario.rol.includes('coordinador')
    ? 'coordinador'
    : usuario.rol.includes('tutor')
      ? 'tutor'
      : 'estudiante';

  return {
    token,
    usuario: usuarioPublico(usuario),
    rol,
  };
}

// Consulta la identidad del usuario autenticado.
async function obtenerIdentidad(id) {
  const usuario = await repository.obtenerDatosUsuario(id);

  if (!usuario) {
    throw errorHttp(404, 'Usuario no encontrado.');
  }

  if (usuario.estado !== 'activo') {
    throw errorHttp(403, 'La cuenta no se encuentra activa.');
  }

  return usuarioPublico(usuario);
}

// Incrementa la versión del token para invalidar JWT emitidos previamente.
async function cerrarSesion(id) {
  await Usuario.increment('tokenVersion', { by: 1, where: { id } });
}

export default {
  registrar,
  ingresar,
  obtenerIdentidad,
  cerrarSesion,
};
