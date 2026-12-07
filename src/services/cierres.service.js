import { Op } from 'sequelize';
import repository from '../repositories/cierres.repository.js';
import agendaRepository, { resumenPersona } from '../repositories/sesiones.repository.js';
import errorHttp from '../utils/errorHttp.js';

const PLAZO_CIERRE_MS = 72 * 60 * 60 * 1000;
const ESTADOS = ['programada', 'realizada', 'no-asistio', 'cancelada', 'pendiente', 'rechazada', 'horario-propuesto'];
const ASISTENCIAS = ['asistenciaEstudiante', 'asistenciaTutor'];

function comprobarRol(usuario, rol) {
  if (!['tutor', 'estudiante'].includes(rol)) throw errorHttp(400, 'El rol debe ser tutor o estudiante.');
  if (!usuario.rol.includes(rol)) throw errorHttp(403, 'Tu cuenta no tiene el rol solicitado.');
  return rol === 'tutor' ? { tutorId: usuario.id } : { estudianteId: usuario.id };
}

function filtrosValidos({ curso, desde, hasta, estado }) {
  for (const fecha of [desde, hasta]) {
    if (fecha === undefined) continue;
    const iso = typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha)
      ? new Date(fecha + 'T00:00:00Z') : null;
    if (!iso || Number.isNaN(iso.getTime()) || iso.toISOString().slice(0, 10) !== fecha || fecha.startsWith('0000')) {
      throw errorHttp(400, 'Usa fechas válidas en formato AAAA-MM-DD.');
    }
  }
  if (desde && hasta && desde > hasta) throw errorHttp(400, 'La fecha Desde debe ser anterior o igual a Hasta.');
  if (curso !== undefined && (typeof curso !== 'string' || !curso.trim() || curso.length > 50)) {
    throw errorHttp(400, 'Indica un código de curso válido.');
  }
  if (estado !== undefined && !ESTADOS.includes(estado)) throw errorHttp(400, 'El estado no es válido.');
  return { curso: curso?.trim(), desde, hasta, estado };
}

function comprobarCodigo(codigo) {
  if (!codigo.trim() || codigo.length > 50) throw errorHttp(400, 'El código de sesión no es válido.');
}

function camposPermitidos(body, campos) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((campo) => !campos.includes(campo))) {
    throw errorHttp(400, 'El formulario contiene campos no permitidos.');
  }
}

function texto(body, campo, maximo, errores, requerido = false) {
  const valor = body[campo] ?? '';
  if (typeof valor !== 'string' || valor.length > maximo) {
    errores[campo] = 'Escribe un texto de hasta ' + maximo + ' caracteres.';
    return '';
  }
  if (requerido && !valor.trim()) errores[campo] = 'Completa este campo.';
  return valor.trim();
}

function datosCierre(body, finalizado) {
  camposPermitidos(body, [...ASISTENCIAS, 'duracionRealMin', 'notas', 'temasPendientes']);
  const errores = {};
  const datos = {};
  for (const campo of ASISTENCIAS) {
    const valor = body[campo];
    if (typeof valor !== 'boolean' && (finalizado || valor != null)) {
      errores[campo] = 'Indica si la persona asistió.';
    }
    datos[campo] = valor ?? null;
  }
  const realizados = datos.asistenciaEstudiante === true && datos.asistenciaTutor === true;
  const hayAusencia = datos.asistenciaEstudiante === false || datos.asistenciaTutor === false;
  const duracion = body.duracionRealMin;

  if (finalizado && realizados) {
    if (!Number.isInteger(duracion) || duracion < 15 || duracion > 240 || duracion % 15 !== 0) {
      errores.duracionRealMin = 'Selecciona una duración de 15 a 240 minutos, en intervalos de 15.';
    }
  } else if (!finalizado && duracion != null) {
    const validaAusencia = hayAusencia && duracion === 0;
    const validaRango = Number.isInteger(duracion) && duracion >= 15 && duracion <= 240 && duracion % 15 === 0;
    if (!validaAusencia && !validaRango) {
      errores.duracionRealMin = 'Selecciona una duración de 15 a 240 minutos, en intervalos de 15.';
    }
  }

  datos.notas = texto(body, 'notas', 3000, errores, finalizado && realizados);
  datos.temasPendientes = texto(body, 'temasPendientes', 2000, errores);
  if (Object.keys(errores).length) throw errorHttp(400, 'Revisa los campos indicados.', errores);
  datos.duracionRealMin = finalizado && !realizados ? 0 : duracion ?? null;
  if (finalizado && !realizados) {
    datos.notas = '';
    datos.temasPendientes = '';
  }
  return datos;
}

function datosMaterial(body) {
  camposPermitidos(body, ['titulo', 'url', 'descripcion']);
  const errores = {};
  const titulo = texto(body, 'titulo', 120, errores, true);
  const descripcion = texto(body, 'descripcion', 500, errores);
  const url = texto(body, 'url', 2048, errores, true);
  if (!errores.url) {
    try {
      const enlace = new URL(url);
      if (!['http:', 'https:'].includes(enlace.protocol) || !enlace.hostname || enlace.username || enlace.password) {
        throw new Error('URL inválida');
      }
    } catch {
      errores.url = 'Ingresa un enlace válido que empiece con https:// o http://.';
    }
  }
  if (Object.keys(errores).length) throw errorHttp(400, 'Revisa los campos indicados.', errores);
  return { titulo, descripcion, url };
}

function presentar(sesion, rol) {
  const { materiales, cierre, ...datos } = sesion.get({ plain: true });
  delete datos.createdAt;
  delete datos.updatedAt;
  const publicado = rol === 'tutor' || cierre?.finalizado ? cierre : null;
  return {
    ...datos,
    tutor: resumenPersona(datos.tutor),
    estudiante: resumenPersona(datos.estudiante),
    tema: datos.tema ?? '',
    horaInicio: datos.horaInicio?.slice(0, 5) ?? '',
    horaFin: datos.horaFin?.slice(0, 5) ?? '',
    cierre: {
      sesionCodigo: sesion.codigo,
      asistenciaEstudiante: publicado?.asistenciaEstudiante ?? null,
      asistenciaTutor: publicado?.asistenciaTutor ?? null,
      duracionRealMin: publicado?.duracionRealMin ?? null,
      notas: publicado?.notas ?? '',
      temasPendientes: publicado?.temasPendientes ?? '',
      estadoFinal: publicado?.estadoFinal ?? null,
      finalizado: publicado?.finalizado ?? false,
      cerradoEn: publicado?.cerradoEn ?? null,
      actualizadoEn: publicado?.updatedAt ?? null,
      material: materiales.map(({ id, titulo, url, descripcion }) => ({ id, titulo, url, descripcion })),
    },
  };
}

async function listar(usuario, query) {
  const rol = query.rol ?? 'estudiante';
  const sesiones = await repository.listar(comprobarRol(usuario, rol), filtrosValidos(query));
  return sesiones.map((sesion) => presentar(sesion, rol));
}

async function detalle(usuario, codigo, rol) {
  comprobarCodigo(codigo);
  if (rol !== undefined) {
    const sesion = await repository.detalle(codigo, comprobarRol(usuario, rol));
    if (!sesion) throw errorHttp(404, 'Sesión no encontrada.');
    return presentar(sesion, rol);
  }

  const condicionesParticipante = [];
  if (usuario.rol.includes('tutor')) condicionesParticipante.push({ tutorId: usuario.id });
  if (usuario.rol.includes('estudiante')) condicionesParticipante.push({ estudianteId: usuario.id });
  if (!condicionesParticipante.length) {
    throw errorHttp(403, 'Tu cuenta no tiene el rol solicitado.');
  }

  const filtro = condicionesParticipante.length === 1
    ? condicionesParticipante[0]
    : { [Op.or]: condicionesParticipante };
  const sesion = await repository.detalle(codigo, filtro);
  if (!sesion) throw errorHttp(404, 'Sesión no encontrada.');

  const rolDetectado = sesion.tutorId === usuario.id && usuario.rol.includes('tutor')
    ? 'tutor'
    : 'estudiante';
  return presentar(sesion, rolDetectado);
}

function modificarSesion(usuario, codigo, accion) {
  comprobarCodigo(codigo);
  const participante = comprobarRol(usuario, 'tutor');
  return agendaRepository.transaccion(async (transaction) => {
    const sesion = await repository.bloquearSesion(codigo, usuario.id, transaction);
    if (!sesion) throw errorHttp(404, 'Sesión no encontrada.');
    if (sesion.estado === 'cancelada') throw errorHttp(409, 'La sesión está cancelada.');
    await accion(sesion, transaction);
    return presentar(await repository.detalle(codigo, participante, transaction), 'tutor');
  });
}

function guardarCierre(usuario, codigo, body, finalizado) {
  return modificarSesion(usuario, codigo, async (sesion, transaction) => {
    const anterior = await repository.buscarCierre(codigo, transaction);
    if (sesion.estado !== 'programada' || anterior?.finalizado) {
      throw errorHttp(409, 'Solo se puede cerrar una sesión programada.');
    }
    const fin = sesion.fecha && sesion.horaFin
      ? Date.parse(sesion.fecha + 'T' + sesion.horaFin + '-05:00') : NaN;
    const ahora = Date.now();
    if (!Number.isFinite(fin)) throw errorHttp(409, 'La sesión no tiene un horario válido.');
    if (ahora < fin) throw errorHttp(409, 'Podrás cerrar la sesión cuando termine el bloque horario.');
    if (ahora > fin + PLAZO_CIERRE_MS) throw errorHttp(409, 'Venció el plazo de 72 horas para cerrar esta sesión.');

    const datos = datosCierre(body, finalizado);
    const realizado = datos.asistenciaEstudiante && datos.asistenciaTutor;
    const estadoFinal = finalizado ? (realizado ? 'realizada' : 'no-asistio') : null;
    const cerradoEn = finalizado ? new Date(ahora) : null;
    await repository.guardarCierre({ ...datos, sesionCodigo: codigo, finalizado, estadoFinal, cerradoEn }, transaction);
    if (finalizado) {
      const evento = {
        fecha: cerradoEn,
        evento: 'Cierre registrado · ' + (realizado ? 'Realizada' : 'No asistió'),
        actor: (usuario.nombres + ' ' + usuario.apellidos).slice(0, 120),
      };
      await repository.registrarDesenlace(sesion, estadoFinal, evento, transaction);
    }
  });
}

function crearMaterial(usuario, codigo, body) {
  return modificarSesion(usuario, codigo, (_, transaction) => (
    repository.crearMaterial(codigo, datosMaterial(body), transaction)
  ));
}

function modificarMaterial(usuario, codigo, id, body, eliminar = false) {
  return modificarSesion(usuario, codigo, async (_, transaction) => {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
      throw errorHttp(400, 'El identificador del enlace no es válido.');
    }
    const datos = eliminar ? null : datosMaterial(body);
    if (!await repository.modificarMaterial(codigo, id, datos, transaction)) {
      throw errorHttp(404, 'El enlace ya no existe.');
    }
  });
}

async function resumen(usuario, query) {
  comprobarRol(usuario, 'tutor');
  const registros = await repository.cierresPorTutor(usuario.id, filtrosValidos(query));
  const cursos = new Map();
  const cierres = new Map();
  let minutos = 0;
  let sesiones = 0;
  for (const { fecha, curso, estado, cierre } of registros) {
    const mes = fecha.slice(0, 7);
    cierres.set(mes, (cierres.get(mes) ?? 0) + 1);
    if (estado !== 'realizada' || cierre.estadoFinal !== estado || !(cierre.duracionRealMin > 0)) continue;
    const grupo = cursos.get(curso.codigo) ?? { ...curso, minutos: 0, sesiones: 0 };
    grupo.minutos += cierre.duracionRealMin;
    grupo.sesiones += 1;
    cursos.set(curso.codigo, grupo);
    minutos += cierre.duracionRealMin;
    sesiones += 1;
  }
  return {
    minutos,
    sesiones,
    porCurso: [...cursos.values()].sort((a, b) => b.minutos - a.minutos || a.codigo.localeCompare(b.codigo)),
    cierresPorMes: [...cierres].map(([mes, cantidad]) => ({ mes, cantidad })),
  };
}

export default { listar, detalle, guardarCierre, crearMaterial, modificarMaterial, resumen };
