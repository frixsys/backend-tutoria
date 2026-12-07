// Normaliza el correo para evitar diferencias
// por espacios o letras mayúsculas.
export function normalizarCorreo(correo) {
  return String(correo ?? '').trim().toLowerCase();
}

// Valida el formato del correo institucional.
export function correoInstitucionalValido(correo) {
  return (
    typeof correo === 'string' &&
    /^[^\s@]+@(aloe\.)?ulima\.edu\.pe$/i.test(normalizarCorreo(correo)) &&
    normalizarCorreo(correo).length <= 150
  );
}

function cicloValido(valor) {
  if (typeof valor === 'number') {
    return Number.isInteger(valor) && valor >= 1 && valor <= 12;
  }
  if (typeof valor === 'string' && /^\d+$/.test(valor.trim())) {
    const numero = Number(valor.trim());
    return Number.isInteger(numero) && numero >= 1 && numero <= 12;
  }
  return false;
}

function fotoUrlValida(valor) {
  if (typeof valor !== 'string' || valor.length > 255) return false;
  const limpia = valor.trim();
  if (/^\/img\/[a-zA-Z0-9._-]+$/.test(limpia)) return true;

  try {
    const url = new URL(limpia);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

// Valida los datos del inicio de sesión.
export function validarIngreso(datos = {}) {
  const errores = {};

  if (!correoInstitucionalValido(datos.correo)) {
    errores.correo = 'Ingresa un correo institucional válido.';
  }

  if (typeof datos.contrasena !== 'string' || !datos.contrasena) {
    errores.contrasena = 'Ingresa tu contraseña.';
  }

  return errores;
}

// Valida la longitud de la contraseña.
export function contrasenaValida(contrasena) {
  return (
    typeof contrasena === 'string' &&
    contrasena.length >= 8 &&
    Buffer.byteLength(contrasena, 'utf8') <= 72
  );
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
      errores[campo] = 'Escribe entre 2 y 100 caracteres.';
    }
  }

  if (!cicloValido(datos.ciclo)) {
    errores.ciclo = 'Selecciona un ciclo del 1 al 12.';
  }

  if (!contrasenaValida(datos.contrasena)) {
    errores.contrasena = 'Usa al menos 8 caracteres y un máximo de 72 bytes.';
  }

  if (!datos.confirmacion || datos.confirmacion !== datos.contrasena) {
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
        errores[campo] = 'Escribe entre 2 y 100 caracteres.';
      }
    }
  }

  if (datos.ciclo !== undefined && !cicloValido(datos.ciclo)) {
    errores.ciclo = 'Selecciona un ciclo del 1 al 12.';
  }

  if (
    datos.celular !== undefined &&
    datos.celular !== null &&
    datos.celular !== '' &&
    (typeof datos.celular !== 'string' || !/^9\d{8}$/.test(datos.celular))
  ) {
    errores.celular = 'Ingresa un número de celular válido de 9 dígitos.';
  }

  if (
    datos.fotoUrl !== undefined &&
    datos.fotoUrl !== null &&
    datos.fotoUrl !== '' &&
    !fotoUrlValida(datos.fotoUrl)
  ) {
    errores.fotoUrl = 'Ingresa una URL HTTPS válida o una ruta /img/ válida.';
  }

  return errores;
}

// Valida los datos para cambiar la contraseña.
export function validarCambioContrasena(datos = {}) {
  const errores = {};

  if (typeof datos.actual !== 'string' || !datos.actual) {
    errores.actual = 'Ingresa tu contraseña actual.';
  }

  if (!contrasenaValida(datos.nueva)) {
    errores.nueva = 'Usa al menos 8 caracteres y un máximo de 72 bytes.';
  }

  if (!datos.confirmacion || datos.nueva !== datos.confirmacion) {
    errores.confirmacion = 'Las contraseñas no coinciden.';
  }

  return errores;
}
