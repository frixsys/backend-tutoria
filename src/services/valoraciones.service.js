import { UniqueConstraintError, col, fn } from 'sequelize';
import { CierreSesion, PerfilTutor, Sesion, Valoracion, sequelize } from '../models/relaciones.js';
import repository from '../repositories/valoraciones.repository.js';
import errorHttp from '../utils/errorHttp.js';

const ASPECTOS = ['claridad', 'puntualidad', 'dominio'];
const SIETE_DIAS = 7 * 24 * 60 * 60 * 1000;
const MINIMO_PARA_RANKING = 5;
const ordenNombres = new Intl.Collator('es', { sensitivity: 'base' });

function objeto(valor) {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}

function puntajeValido(valor) {
  return Number.isInteger(valor) && valor >= 1 && valor <= 5;
}

function texto(valor, campo, maximo) {
  if (typeof valor !== 'string' || !valor.trim() || valor.trim().length > maximo) {
    throw errorHttp(400, `${campo} debe ser un texto de 1 a ${maximo} caracteres.`);
  }
  return valor.trim();
}

function datosValoracion(body, creacion) {
  if (!objeto(body)) throw errorHttp(400, 'Se requiere un objeto JSON.');

  const permitidos = ['puntaje', 'aspectos', 'comentario'];
  if (creacion) permitidos.push('sesionCodigo');
  if (Object.keys(body).some((campo) => !permitidos.includes(campo))) {
    throw errorHttp(400, 'La valoración contiene campos no permitidos.');
  }

  const datos = {};
  if (creacion || Object.hasOwn(body, 'puntaje')) {
    if (!puntajeValido(body.puntaje)) throw errorHttp(400, 'El puntaje debe ser un entero entre 1 y 5.');
    datos.puntaje = body.puntaje;
  }
  if (creacion || Object.hasOwn(body, 'aspectos')) {
    const { aspectos } = body;
    if (!objeto(aspectos) || Object.keys(aspectos).length !== ASPECTOS.length
      || ASPECTOS.some((campo) => !puntajeValido(aspectos[campo]))) {
      throw errorHttp(400, 'Claridad, puntualidad y dominio deben ser enteros entre 1 y 5.');
    }
    datos.aspectos = aspectos;
  }
  if (Object.hasOwn(body, 'comentario')) {
    if (typeof body.comentario !== 'string' || body.comentario.trim().length > 500) {
      throw errorHttp(400, 'El comentario debe ser un texto de hasta 500 caracteres.');
    }
    datos.comentario = body.comentario.trim();
  }
  if (!Object.keys(datos).length) throw errorHttp(400, 'Indica al menos un campo para actualizar.');
  return datos;
}

async function sincronizarResumenTutor(tutorId, transaction) {
  // Serializa el cálculo para que dos valoraciones de un mismo tutor no sobrescriban el total.
  const perfil = await PerfilTutor.findOne({
    where: { tutorId },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!perfil) return;

  const [resumen] = await Valoracion.findAll({
    attributes: [
      [fn('AVG', col('Valoracion.puntaje')), 'promedio'],
      [fn('COUNT', col('Valoracion.id')), 'totalResenas'],
    ],
    include: [{
      model: Sesion,
      as: 'sesion',
      attributes: [],
      where: { tutorId },
    }],
    raw: true,
    transaction,
  });
  const totalResenas = Number(resumen?.totalResenas ?? 0);
  const promedio = Number(resumen?.promedio ?? 0);
  await perfil.update({ promedio, totalResenas }, { transaction });
}

async function crear(autorId, body) {
  const datos = datosValoracion(body, true);
  const sesionCodigo = texto(body.sesionCodigo, 'sesionCodigo', 50);

  try {
    return await sequelize.transaction(async (transaction) => {
      const bloqueo = { transaction, lock: transaction.LOCK.UPDATE };
      const sesion = await Sesion.findByPk(sesionCodigo, bloqueo);
      if (!sesion || sesion.estudianteId !== autorId) throw errorHttp(404, 'Sesión no encontrada.');

      const cierre = await CierreSesion.findByPk(sesionCodigo, bloqueo);
      const ahora = Date.now();
      if (sesion.estado !== 'realizada' || !cierre?.finalizado || cierre.estadoFinal !== 'realizada'
        || !cierre.asistenciaEstudiante || !cierre.asistenciaTutor || !cierre.cerradoEn
        || cierre.cerradoEn.getTime() > ahora) {
        throw errorHttp(409, 'Solo se puede calificar una sesión realizada con cierre finalizado.');
      }

      const editableHasta = new Date(cierre.cerradoEn.getTime() + SIETE_DIAS);
      if (editableHasta.getTime() < ahora) {
        throw errorHttp(409, 'El plazo para calificar la sesión venció.');
      }
      const creada = await repository.create({
        ...datos,
        sesionCodigo,
        autorId,
        editableHasta,
      }, { transaction });
      await sincronizarResumenTutor(sesion.tutorId, transaction);
      return creada;
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw errorHttp(409, 'La sesión ya tiene una valoración.');
    throw error;
  }
}

function modificar(autorId, id, operacion) {
  const valoracionId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || valoracionId > 2147483647) {
    throw errorHttp(400, 'El identificador de la valoración no es válido.');
  }

  return sequelize.transaction(async (transaction) => {
    const valoracion = await repository.findOneWhere({ id: valoracionId, autorId }, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!valoracion) throw errorHttp(404, 'Valoración no encontrada.');
    if (valoracion.editableHasta.getTime() < Date.now()) {
      throw errorHttp(409, 'El plazo para modificar la valoración venció.');
    }
    const sesion = await Sesion.findByPk(valoracion.sesionCodigo, {
      attributes: ['tutorId'],
      transaction,
    });
    const resultado = await operacion(valoracion, { transaction });
    if (sesion?.tutorId) {
      await sincronizarResumenTutor(sesion.tutorId, transaction);
    }
    return resultado;
  });
}

function actualizar(autorId, id, body) {
  const datos = datosValoracion(body, false);
  return modificar(autorId, id, (valoracion, opciones) => valoracion.update(datos, opciones));
}

function eliminar(autorId, id) {
  return modificar(autorId, id, (valoracion, opciones) => valoracion.destroy(opciones));
}

function listarPropias(autorId, curso) {
  const codigo = curso === undefined ? undefined : texto(curso, 'curso', 20).toUpperCase();
  return repository.listarDelAutor(autorId, codigo);
}

async function resenas(tutorId, filtro, propio = false) {
  texto(tutorId, 'tutorId', 50);
  if (filtro !== undefined && (typeof filtro !== 'string' || !/^[1-5]$/.test(filtro))) {
    throw errorHttp(400, 'El filtro puntaje debe ser un entero entre 1 y 5.');
  }
  const tutor = await repository.perfilParaResenas(tutorId, propio);
  if (!tutor) throw errorHttp(404, 'Tutor no encontrado.');

  const valoraciones = await repository.listarDelTutor(tutorId);
  const distribucion = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const aspectos = { claridad: 0, puntualidad: 0, dominio: 0 };
  const totalResenas = valoraciones.length;
  let suma = 0;
  for (const valoracion of valoraciones) {
    suma += valoracion.puntaje;
    distribucion[valoracion.puntaje]++;
    for (const campo of ASPECTOS) aspectos[campo] += valoracion.aspectos[campo];
  }
  for (const campo of ASPECTOS) aspectos[campo] /= totalResenas || 1;

  return {
    tutor,
    promedio: suma / (totalResenas || 1),
    totalResenas,
    distribucion,
    aspectos,
    resenas: filtro === undefined
      ? valoraciones
      : valoraciones.filter((valoracion) => valoracion.puntaje === Number(filtro)),
  };
}

async function ranking(curso, carrera) {
  const codigo = texto(curso, 'curso', 20).toUpperCase();
  const filtroCarrera = carrera === undefined ? undefined : { carrera: texto(carrera, 'carrera', 120) };
  const perfiles = await repository.perfilesDelCurso(codigo, filtroCarrera);
  if (!perfiles.length) return [];
  const resumen = await repository.resumenPorTutor(perfiles.map(({ tutorId }) => tutorId));
  const totales = new Map(resumen.map((fila) => [fila.tutorId, fila]));

  const filas = [];
  for (const perfil of perfiles) {
    const total = totales.get(perfil.tutorId);
    if (!total || Number(total.totalResenas) < MINIMO_PARA_RANKING) continue;
    filas.push({
      ...perfil.get({ plain: true }),
      promedio: Number(total.promedio),
      totalResenas: Number(total.totalResenas),
    });
  }
  filas.sort((a, b) => b.promedio - a.promedio
    || ordenNombres.compare(`${a.usuario.nombres} ${a.usuario.apellidos}`, `${b.usuario.nombres} ${b.usuario.apellidos}`)
    || a.tutorId.localeCompare(b.tutorId));
  return filas.map((fila, indice) => ({ posicion: indice + 1, ...fila }));
}

export default { crear, actualizar, eliminar, listarPropias, resenas, ranking };
