/**
 * Reglas de negocio de la agenda de sesiones (HU-4).
 * Funciones puras: no leen la base de datos ni dependen de Express.
 * Son las mismas reglas que valida el frontend, repetidas aquí porque
 * el servidor no debe confiar en el cliente (planificacion.md §5.3).
 */

export const ESTADOS = {
  PENDIENTE: 'pendiente',
  PROPUESTO: 'horario-propuesto',
  PROGRAMADA: 'programada',
  REALIZADA: 'realizada',
  NO_ASISTIO: 'no-asistio',
  CANCELADA: 'cancelada',
  RECHAZADA: 'rechazada',
};

export const ESTADOS_VALIDOS = Object.values(ESTADOS);
export const ESTADOS_ACTIVOS = [ESTADOS.PENDIENTE, ESTADOS.PROPUESTO, ESTADOS.PROGRAMADA];
export const MODALIDADES = ['presencial', 'remota'];

export const HORAS_LIMITE_CANCELACION = 12;
export const HORA_APERTURA = '08:00';
export const HORA_CIERRE = '21:00';
export const TEMA_MIN = 10;
export const TEMA_MAX = 200;
export const MOTIVO_MIN = 10;
export const MOTIVO_MAX = 200;
export const MENSAJE_MAX = 200;

// Las horas de los bloques se interpretan siempre en hora de Lima (UTC-5, sin horario de verano).
const DESFASE_LIMA = '-05:00';
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

// ---------------------------------------------------------------------------
// Fechas y horas
// ---------------------------------------------------------------------------
export function esFechaValida(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
}

export function esHoraValida(texto) {
  return typeof texto === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(texto);
}

export function aFecha(fecha, hora = '00:00') {
  return new Date(`${fecha}T${hora}:00${DESFASE_LIMA}`);
}

export function aMinutos(hora) {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

export function sumarMinutos(hora, minutos) {
  const total = aMinutos(hora) + minutos;
  const h = String(Math.floor(total / 60)).padStart(2, '0');
  const m = String(total % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/** Fecha de hoy en Lima como "YYYY-MM-DD". */
export function fechaLima(fecha = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(fecha);
}

/** Fecha y hora de Lima como "2026-09-10T19:42:00" (sin zona), el formato que ya usa el frontend. */
export function fechaHoraLima(fecha) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
    .format(fecha)
    .replace(' ', 'T');
}

export function sumarDias(fecha, dias) {
  const nueva = new Date(`${fecha}T12:00:00Z`);
  nueva.setUTCDate(nueva.getUTCDate() + dias);
  return nueva.toISOString().slice(0, 10);
}

export function diasEntre(desde, hasta) {
  return Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 86400000);
}

export function nombreDia(fecha) {
  return DIAS[new Date(`${fecha}T12:00:00Z`).getUTCDay()];
}

export function formatearFecha(fecha) {
  const [anio, mes, dia] = fecha.split('-');
  return `${dia}/${mes}/${anio}`;
}

/** "lunes 14/09/2026" */
export function formatearFechaLarga(fecha) {
  return `${nombreDia(fecha)} ${formatearFecha(fecha)}`;
}

// ---------------------------------------------------------------------------
// Códigos de sesión
// ---------------------------------------------------------------------------
export function generarCodigo(numero, anio) {
  return `TU-${anio}-${String(numero).padStart(4, '0')}`;
}

export function esCodigoValido(codigo) {
  return typeof codigo === 'string' && /^TU-\d{4}-\d{4,}$/.test(codigo);
}

/** Enlace de la sesión remota: meet.ulima.edu.pe/tu-0184 */
export function enlaceParaSesion(codigo) {
  return `meet.ulima.edu.pe/tu-${codigo.split('-')[2]}`;
}

// ---------------------------------------------------------------------------
// Validaciones (devuelven { campo: mensaje }; vacío = sin errores)
// ---------------------------------------------------------------------------
export function validarBloque(bloque, ahora = new Date()) {
  const campos = {};
  const { fecha, horaInicio, horaFin } = bloque ?? {};

  if (!esFechaValida(fecha)) campos.fecha = 'Indica una fecha válida (AAAA-MM-DD).';

  if (!esHoraValida(horaInicio) || !esHoraValida(horaFin)) {
    campos.horaInicio = 'Indica un horario válido (HH:MM).';
  } else if (aMinutos(horaFin) <= aMinutos(horaInicio)) {
    campos.horaInicio = 'La hora de fin debe ser posterior a la de inicio.';
  } else if (aMinutos(horaInicio) < aMinutos(HORA_APERTURA) || aMinutos(horaFin) > aMinutos(HORA_CIERRE)) {
    campos.horaInicio = `El horario debe estar entre ${HORA_APERTURA} y ${HORA_CIERRE}.`;
  }

  if (!campos.fecha) {
    if (nombreDia(fecha) === 'domingo') {
      campos.fecha = 'Las tutorías se atienden de lunes a sábado.';
    } else if (!campos.horaInicio && aFecha(fecha, horaInicio) <= ahora) {
      campos.fecha = 'Elige un horario posterior al momento actual.';
    }
  }
  return campos;
}

export function validarSolicitud(datos) {
  const campos = {};
  const { tutorId, curso, tema, modalidad } = datos ?? {};

  if (typeof tutorId !== 'string' || tutorId.trim() === '') campos.tutorId = 'Indica el tutor.';
  if (!curso || typeof curso.codigo !== 'string' || curso.codigo.trim() === '') {
    campos.curso = 'Selecciona el curso.';
  }

  const temaLimpio = typeof tema === 'string' ? tema.trim() : '';
  if (temaLimpio.length < TEMA_MIN) campos.tema = `Describe el tema en al menos ${TEMA_MIN} caracteres.`;
  else if (temaLimpio.length > TEMA_MAX) campos.tema = `El tema admite máximo ${TEMA_MAX} caracteres.`;

  if (!MODALIDADES.includes(modalidad)) campos.modalidad = 'Selecciona la modalidad.';
  return campos;
}

export function validarMotivo(motivo) {
  const texto = typeof motivo === 'string' ? motivo.trim() : '';
  if (texto.length < MOTIVO_MIN || texto.length > MOTIVO_MAX) {
    return { motivo: `Indica el motivo del rechazo (entre ${MOTIVO_MIN} y ${MOTIVO_MAX} caracteres).` };
  }
  return {};
}

export function normalizarDia(dia) {
  return String(dia ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function validarDisponibilidad(disponibilidad, bloque) {
  if (!Array.isArray(disponibilidad)) return true;

  const dia = normalizarDia(nombreDia(bloque.fecha));
  const inicio = aMinutos(bloque.horaInicio);
  const fin = aMinutos(bloque.horaFin);

  const cubiertoPorRecurrente = disponibilidad.some(
    (item) =>
      item.tipo === 'recurrente' &&
      item.estado === 'libre' &&
      normalizarDia(item.dia) === dia &&
      inicio >= aMinutos(item.horaInicio) &&
      fin <= aMinutos(item.horaFin)
  );
  if (!cubiertoPorRecurrente) return false;

  const bloqueadoPorExcepcion = disponibilidad.some(
    (item) =>
      item.tipo === 'excepcion' &&
      item.fecha === bloque.fecha &&
      inicio < aMinutos(item.horaFin) &&
      aMinutos(item.horaInicio) < fin
  );
  return !bloqueadoPorExcepcion;
}

// ---------------------------------------------------------------------------
// Solapamiento
// ---------------------------------------------------------------------------
export function huboCruce(a, b) {
  return (
    a.fecha === b.fecha &&
    aMinutos(a.horaInicio) < aMinutos(b.horaFin) &&
    aMinutos(b.horaInicio) < aMinutos(a.horaFin)
  );
}

function sesionOcupaBloque(sesion, incluirPendientes) {
  if (sesion.estado === ESTADOS.PROGRAMADA) return true;
  if (sesion.estado === ESTADOS.PENDIENTE) return incluirPendientes;
  if (sesion.estado === ESTADOS.PROPUESTO) {
    const previo = sesion.horarioAlternativo?.estadoPrevio;
    if (previo === ESTADOS.PROGRAMADA || !previo) return true;
    if (previo === ESTADOS.PENDIENTE) return incluirPendientes;
  }
  return false;
}

function cruceDeUsuario(sesiones, usuarioId, bloque, incluirPendientes, excluirCodigo) {
  return (
    sesiones.find(
      (sesion) =>
        sesion.codigo !== excluirCodigo &&
        sesionOcupaBloque(sesion, incluirPendientes) &&
        (sesion.tutorId === usuarioId || sesion.estudianteId === usuarioId) &&
        huboCruce(sesion, bloque)
    ) || null
  );
}

/**
 * Primer cruce encontrado: { tipo: 'estudiante' | 'tutor', usuarioId, sesion } o null.
 * Se revisa a cada persona en cualquiera de sus dos roles. Para el estudiante cuentan
 * también sus solicitudes pendientes si `incluirPendientes` es true.
 * Las sesiones en `horario-propuesto` provenientes de `programada` siguen reservando su bloque original.
 */
export function buscarSolapamiento(
  sesiones,
  bloque,
  { tutorId, estudianteId, excluirCodigo = null, incluirPendientes = false }
) {
  const delEstudiante = cruceDeUsuario(sesiones, estudianteId, bloque, incluirPendientes, excluirCodigo);
  if (delEstudiante) return { tipo: 'estudiante', usuarioId: estudianteId, sesion: delEstudiante };

  const delTutor = cruceDeUsuario(sesiones, tutorId, bloque, false, excluirCodigo);
  if (delTutor) return { tipo: 'tutor', usuarioId: tutorId, sesion: delTutor };

  return null;
}

function describirSesion(sesion, usuarioId) {
  const otro = sesion.tutorId === usuarioId ? sesion.estudiante : sesion.tutor;
  const nombre = otro?.nombreCompleto ?? 'otra persona';
  return `el ${formatearFechaLarga(sesion.fecha)} de ${sesion.horaInicio} a ${sesion.horaFin} con ${nombre} (${sesion.curso.codigo})`;
}

/** Mensaje según quién intenta agendar (rolActor) y a quién pertenece el cruce. */
export function mensajeSolapamiento(cruce, rolActor, sufijo) {
  const { tipo, usuarioId, sesion } = cruce;
  if (tipo === rolActor) {
    const que = sesion.estado === ESTADOS.PENDIENTE ? 'una solicitud pendiente' : 'una sesión programada';
    return `Ya tienes ${que} ${describirSesion(sesion, usuarioId)}. ${sufijo}`;
  }
  if (rolActor === 'estudiante') {
    return 'Este bloque ya no está disponible: el tutor tiene otra sesión programada en ese horario. Elige otro bloque.';
  }
  return `El estudiante ya tiene una sesión programada ${describirSesion(sesion, usuarioId)}. ${sufijo}`;
}

// ---------------------------------------------------------------------------
// Estados y ventanas de tiempo
// ---------------------------------------------------------------------------
export function esActiva(sesion) {
  return ESTADOS_ACTIVOS.includes(sesion.estado);
}

export function horasHastaInicio(sesion, ahora = new Date()) {
  return (aFecha(sesion.fecha, sesion.horaInicio).getTime() - ahora.getTime()) / 3600000;
}

/** Una solicitud siempre se puede cancelar; una sesión programada, hasta 12 h antes del inicio. */
export function evaluarCancelacion(sesion, ahora = new Date()) {
  if (!esActiva(sesion)) return { permitido: false, motivo: 'La sesión ya no está activa.' };
  if (sesion.estado === ESTADOS.PROGRAMADA && horasHastaInicio(sesion, ahora) < HORAS_LIMITE_CANCELACION) {
    return {
      permitido: false,
      motivo: `Solo se puede cancelar hasta ${HORAS_LIMITE_CANCELACION} horas antes del inicio.`,
    };
  }
  return { permitido: true, motivo: null };
}

export function bloqueVigente(bloque, ahora = new Date()) {
  return aFecha(bloque.fecha, bloque.horaInicio) > ahora;
}

export function rolEn(sesion, usuarioId) {
  if (sesion.tutorId === usuarioId) return 'tutor';
  if (sesion.estudianteId === usuarioId) return 'estudiante';
  return null;
}
