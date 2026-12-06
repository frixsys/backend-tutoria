// Normaliza el correo para evitar diferencias
// por espacios o letras mayúsculas.
export function normalizarCorreo(correo) {
  return String(correo ?? '').trim().toLowerCase();
}

// Valida el formato del correo institucional.
export function correoInstitucionalValido(correo) {
  return /^[^\s@]+@(aloe\.)?ulima\.edu\.pe$/i.test(
    normalizarCorreo(correo)
  ) && normalizarCorreo(correo).length <= 150;
}

// Valida los datos del inicio de sesión.
export function validarIngreso(datos = {}) {
  const errores = {};

  if (!correoInstitucionalValido(datos.correo)) {
    errores.correo =
      'Ingresa un correo institucional válido.';
  }

  if (
    typeof datos.contrasena !== 'string' ||
    !datos.contrasena
  ) {
    errores.contrasena = 'Ingresa tu contraseña.';
  }

  return errores;
}

// Valida la longitud de la contraseña.
export function contrasenaValida(contrasena) {
  return typeof contrasena === 'string' &&
    contrasena.length >= 8 &&
    Buffer.byteLength(contrasena, 'utf8') <= 72;
}

// Valida los datos de registro.
export function validarRegistro(datos = {}) {
  const errores = validarIngreso(datos);

  for (const campo of ['nombres', 'apellidos', 'carrera']) {
    const valor = datos[campo];

    if (
      typeof valor !== 'string' ||
      valor.trim().length < 2 ||
      valor.trim().length > 100
    ) {
      errores[campo] =
        'Escribe entre 2 y 100 caracteres.';
    }
  }

  const ciclo = Number(datos.ciclo);

  if (
    !Number.isInteger(ciclo) ||
    ciclo < 1 ||
    ciclo > 12
  ) {
    errores.ciclo = 'Selecciona un ciclo del 1 al 12.';
  }

  if (!contrasenaValida(datos.contrasena)) {
    errores.contrasena =
      'Usa al menos 8 caracteres y un máximo de 72 bytes.';
  }

  if (
    !datos.confirmacion ||
    datos.confirmacion !== datos.contrasena
  ) {
    errores.confirmacion = 'Las contraseñas no coinciden.';
  }

  return errores;
}

// Valida la edición de los datos personales.
export function validarEdicionCuenta(datos = {}) {
  const errores = {};

  for (const campo of ['nombres', 'apellidos', 'carrera']) {
    if (datos[campo] !== undefined) {
      const valor = datos[campo];

      if (
        typeof valor !== 'string' ||
        valor.trim().length < 2 ||
        valor.trim().length > 100
      ) {
        errores[campo] =
          'Escribe entre 2 y 100 caracteres.';
      }
    }
  }

  if (datos.ciclo !== undefined) {
    const ciclo = Number(datos.ciclo);

    if (
      !Number.isInteger(ciclo) ||
      ciclo < 1 ||
      ciclo > 12
    ) {
      errores.ciclo = 'Selecciona un ciclo del 1 al 12.';
    }
  }

  if (
    datos.celular !== undefined &&
    datos.celular !== null &&
    datos.celular !== '' &&
    (
      typeof datos.celular !== 'string' ||
      !/^9\d{8}$/.test(datos.celular)
    )
  ) {
    errores.celular =
      'Ingresa un número de celular válido de 9 dígitos.';
  }

  if (
    datos.fotoUrl !== undefined &&
    datos.fotoUrl !== null &&
    datos.fotoUrl !== ''
  ) {
    try {
      const url = new URL(datos.fotoUrl);

      if (
        url.protocol !== 'https:' ||
        datos.fotoUrl.length > 255
      ) {
        throw new Error();
      }
    } catch {
      errores.fotoUrl =
        'Ingresa una URL HTTPS válida.';
    }
  }

  return errores;
}

// Valida los datos para cambiar la contraseña.
export function validarCambioContrasena(datos = {}) {
  const errores = {};

  if (
    typeof datos.actual !== 'string' ||
    !datos.actual
  ) {
    errores.actual = 'Ingresa tu contraseña actual.';
  }

  if (!contrasenaValida(datos.nueva)) {
    errores.nueva =
      'Usa al menos 8 caracteres y un máximo de 72 bytes.';
  }

  if (
    !datos.confirmacion ||
    datos.nueva !== datos.confirmacion
  ) {
    errores.confirmacion = 'Las contraseñas no coinciden.';
  }

  return errores;
}
