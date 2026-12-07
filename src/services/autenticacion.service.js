
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { UniqueConstraintError } from 'sequelize';

import repository from '../repositories/usuarios.repository.js';
import errorHttp from '../utils/errorHttp.js';

import {
  normalizarCorreo,
  validarIngreso,
  validarRegistro
} from '../utils/validacionesUsuario.js';

// Devuelve los datos del usuario sin su contraseña.
function usuarioPublico(usuario) {
  const datos = usuario.get({ plain: true });
  delete datos.passwordHash;
  return datos;
}

// Comprueba si existen errores de validacion.
function comprobarValidaciones(errores) {
  if (Object.keys(errores).length > 0) {
    const error = errorHttp(400, 'Datos invalidos.');
    error.detalles = errores;
    throw error;
  }
}

// Registra un nuevo estudiante.
async function registrar(body) {

  comprobarValidaciones(validarRegistro(body ?? {}));

  const correo = normalizarCorreo(body.correo);

  // El registro publico es solo para estudiantes.
  if (!correo.endsWith('@aloe.ulima.edu.pe')) {
    const error = errorHttp(400, 'Correo institucional invalido.');
    error.detalles = {
      correo: 'Utiliza tu correo @aloe.ulima.edu.pe.'
    };
    throw error;
  }

  // Comprueba si el correo ya esta registrado.
  const existente = await repository.buscarPorCorreo(correo);

  if (existente) {
    throw errorHttp(409, 'Este correo ya tiene una cuenta.');
  }

  // Protege la contrasena mediante bcrypt.
  const passwordHash = await bcrypt.hash(body.contrasena, 10);

  try {
    const usuario = await repository.create({
      id: `usr-${randomUUID()}`,
      nombres: body.nombres.trim(),
      apellidos: body.apellidos.trim(),
      correo,
      passwordHash,
      carrera: body.carrera.trim(),
      ciclo: Number(body.ciclo),
      rol: ['estudiante'],
      estado: 'activo'
    });

    return usuarioPublico(usuario);

  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw errorHttp(409, 'Este correo ya tiene una cuenta.');
    }

    throw error;
  }
}

// Inicia sesion.
async function ingresar(body) {

  comprobarValidaciones(validarIngreso(body ?? {}));

  const correo = normalizarCorreo(body.correo);

  const usuario = await repository.buscarPorCorreo(correo);

  // Comprueba que el usuario exista.
  if (!usuario || !usuario.passwordHash) {
    throw errorHttp(401, 'Correo o contraseña incorrectos.');
  }

  // Compara la contrasena con el hash almacenado.
  const coincide = await bcrypt.compare(
    body.contrasena,
    usuario.passwordHash
  );

  if (!coincide) {
    throw errorHttp(401, 'Correo o contraseña incorrectos.');
  }

  // Comprueba el estado de la cuenta.
  if (usuario.estado !== 'activo') {
    throw errorHttp(403, 'Tu cuenta no se encuentra activa.');
  }

  const secreto = process.env.JWT_SECRET;

  if (!secreto) {
    throw errorHttp(503, 'La autenticacion no esta configurada.');
  }

  // Genera el token de acceso.
  const token = jwt.sign(
    {
      sub: usuario.id,
      rol: usuario.rol
    },
    secreto,
    {
      algorithm: 'HS256',
      expiresIn: '24h'
    }
  );

  // Determina el rol principal al iniciar sesion.
  const rol = usuario.rol.includes('coordinador')
    ? 'coordinador'
    : usuario.rol.includes('tutor')
      ? 'tutor'
      : 'estudiante';

  return {
    token,
    usuario: usuarioPublico(usuario),
    rol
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

export default {
  registrar,
  ingresar,
  obtenerIdentidad
};
