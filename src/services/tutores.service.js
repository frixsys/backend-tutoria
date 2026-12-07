
import repository from '../repositories/tutores.repository.js';
import errorHttp from '../utils/errorHttp.js';
import { HORA_APERTURA, HORA_CIERRE } from './reglasSesion.js';

const DIAS_SEMANA = [
  'lunes',
  'martes',
  'miercoles',
  'jueves',
  'viernes',
  'sabado',
];

const DIAS_FECHA = [
  'domingo',
  'lunes',
  'martes',
  'miercoles',
  'jueves',
  'viernes',
  'sabado',
];

const MODALIDADES = ['presencial', 'remota', 'ambas'];
const NIVELES = ['basico', 'intermedio', 'avanzado'];
const HORA_COMPLETA = /^(?:[01]\d|2[0-3]):00$/;
const HORA_VALIDA = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function validarObjeto(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw errorHttp(400, 'Se requiere un objeto JSON.');
  }

  return body;
}

function validarCampos(body, permitidos) {
  const desconocidos = Object.keys(body).filter(
    (campo) => !permitidos.includes(campo)
  );

  if (desconocidos.length > 0) {
    throw errorHttp(
      400,
      `Campos no permitidos: ${desconocidos.join(', ')}.`
    );
  }
}

function validarTexto(valor, campo, maximo) {
  if (typeof valor !== 'string') {
    throw errorHttp(400, `El campo ${campo} debe ser texto.`);
  }

  const texto = valor.trim();

  if (!texto) {
    throw errorHttp(400, `El campo ${campo} es obligatorio.`);
  }

  if (texto.length > maximo) {
    throw errorHttp(
      400,
      `El campo ${campo} no puede superar ${maximo} caracteres.`
    );
  }

  return texto;
}

function validarModalidad(valor) {
  if (!MODALIDADES.includes(valor)) {
    throw errorHttp(400, 'La modalidad indicada no es válida.');
  }

  return valor;
}

function validarCodigoCurso(valor) {
  return validarTexto(valor, 'codigo', 20).toUpperCase();
}

function validarCurso(body, parcial = false) {
  validarObjeto(body);
  validarCampos(body, ['codigo', 'nombre', 'nivel', 'experiencia']);

  const datos = {};

  if (!parcial || body.codigo !== undefined) {
    datos.codigo = validarCodigoCurso(body.codigo);
  }

  if (!parcial || body.nombre !== undefined) {
    datos.nombre = validarTexto(body.nombre, 'nombre', 100);
  }

  if (body.nivel !== undefined) {
    if (!NIVELES.includes(body.nivel)) {
      throw errorHttp(400, 'El nivel indicado no es válido.');
    }

    datos.nivel = body.nivel;
  } else if (!parcial) {
    datos.nivel = 'intermedio';
  }

  if (!parcial || body.experiencia !== undefined) {
    datos.experiencia = validarTexto(body.experiencia, 'experiencia', 300);
  }

  if (Object.keys(datos).length === 0) {
    throw errorHttp(400, 'Indica al menos un campo para actualizar.');
  }

  return datos;
}

function esDuplicado(error) {
  return (
    error?.name === 'SequelizeUniqueConstraintError' ||
    error?.original?.code === '23505'
  );
}

function validarHora(valor, campo) {
  if (typeof valor !== 'string' || !HORA_COMPLETA.test(valor)) {
    throw errorHttp(400, `El campo ${campo} debe tener formato HH:00.`);
  }

  return valor;
}

function validarRangoHorario(horaInicio, horaFin) {
  if (horaInicio >= horaFin) {
    throw errorHttp(
      400,
      'La hora de inicio debe ser anterior a la hora de fin.'
    );
  }

  if (horaInicio < HORA_APERTURA || horaFin > HORA_CIERRE) {
    throw errorHttp(
      400,
      `Los horarios deben estar entre ${HORA_APERTURA} y ${HORA_CIERRE}.`
    );
  }
}

function hayCruce(inicioA, finA, inicioB, finB) {
  return inicioA < finB && finA > inicioB;
}

function validarBloquesRecurrentes(body) {
  validarObjeto(body);
  validarCampos(body, ['bloques']);

  if (!Array.isArray(body.bloques)) {
    throw errorHttp(400, 'El campo bloques debe ser una lista.');
  }

  const bloques = body.bloques.map((bloque, indice) => {
    validarObjeto(bloque);
    validarCampos(bloque, ['dia', 'horaInicio', 'horaFin']);

    if (!DIAS_SEMANA.includes(bloque.dia)) {
      throw errorHttp(
        400,
        `El día del bloque ${indice + 1} debe estar entre lunes y sábado.`
      );
    }

    const horaInicio = validarHora(bloque.horaInicio, 'horaInicio');
    const horaFin = validarHora(bloque.horaFin, 'horaFin');

    validarRangoHorario(horaInicio, horaFin);

    return {
      dia: bloque.dia,
      horaInicio,
      horaFin,
    };
  });

  for (let i = 0; i < bloques.length; i += 1) {
    for (let j = i + 1; j < bloques.length; j += 1) {
      const primero = bloques[i];
      const segundo = bloques[j];

      if (
        primero.dia === segundo.dia &&
        hayCruce(
          primero.horaInicio,
          primero.horaFin,
          segundo.horaInicio,
          segundo.horaFin
        )
      ) {
        throw errorHttp(
          400,
          `Hay horarios que se cruzan el día ${primero.dia}.`
        );
      }
    }
  }

  return bloques;
}

function validarFecha(fecha) {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw errorHttp(400, 'La fecha debe tener formato AAAA-MM-DD.');
  }

  const fechaUTC = new Date(`${fecha}T00:00:00.000Z`);

  if (
    Number.isNaN(fechaUTC.getTime()) ||
    fechaUTC.toISOString().slice(0, 10) !== fecha
  ) {
    throw errorHttp(400, 'La fecha indicada no es válida.');
  }

  const dia = DIAS_FECHA[fechaUTC.getUTCDay()];

  if (!DIAS_SEMANA.includes(dia)) {
    throw errorHttp(
      400,
      'Las excepciones solo se pueden registrar de lunes a sábado.'
    );
  }

  return dia;
}

function validarExcepcion(body) {
  validarObjeto(body);
  validarCampos(body, ['fecha', 'horaInicio', 'horaFin']);

  const dia = validarFecha(body.fecha);
  const horaInicio = validarHora(body.horaInicio, 'horaInicio');
  const horaFin = validarHora(body.horaFin, 'horaFin');

  validarRangoHorario(horaInicio, horaFin);

  return {
    fecha: body.fecha,
    dia,
    horaInicio,
    horaFin,
  };
}

function validarIdExcepcion(id) {
  if (typeof id !== 'string' || !/^\d+$/.test(id)) {
    throw errorHttp(400, 'El identificador de la excepción no es válido.');
  }

  const numero = Number(id);

  if (!Number.isSafeInteger(numero) || numero <= 0) {
    throw errorHttp(400, 'El identificador de la excepción no es válido.');
  }

  return numero;
}

function formatearPerfilTutor(perfil) {
  const usuario = perfil.usuario || {};
  const fotoUrl = usuario.fotoUrl || perfil.fotoUrl || null;

  return {
    id: usuario.id || perfil.tutorId,
    nombres: usuario.nombres || '',
    apellidos: usuario.apellidos || '',
    carrera: usuario.carrera || null,
    ciclo: usuario.ciclo ?? null,
    fotoUrl,
    rol: Array.isArray(usuario.rol) ? usuario.rol : ['tutor'],
    perfilTutor: {
      activo: Boolean(perfil.activo),
      biografia: perfil.biografia ?? '',
      modalidad: perfil.modalidad || 'remota',
      sedePreferencia: perfil.sedePreferencia ?? null,
      promedio: Number(perfil.promedio ?? 0),
      totalResenas: Number(perfil.totalResenas ?? 0),
      publicadoDesde: perfil.publicadoDesde ?? null,
      fotoUrl: perfil.fotoUrl || fotoUrl,
      cursos: Array.isArray(perfil.cursos) ? perfil.cursos : [],
    },
    disponibilidad: Array.isArray(perfil.disponibilidad)
      ? perfil.disponibilidad.map((bloque) =>
          typeof bloque.get === 'function'
            ? bloque.get({ plain: true })
            : bloque
        )
      : [],
  };
}

async function obtenerPerfilFormateado(usuarioId, transaction) {
  const perfil = await repository.obtenerPerfilCompleto(
    usuarioId,
    transaction
  );

  return perfil ? formatearPerfilTutor(perfil) : null;
}

function minutosDesdeHora(hora) {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * 60 + minutos;
}

function validarHorarioSesion(horario) {
  const fechaUTC = horario?.fecha
    ? new Date(`${horario.fecha}T00:00:00.000Z`)
    : null;

  if (
    !horario ||
    typeof horario.fecha !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(horario.fecha) ||
    !fechaUTC ||
    Number.isNaN(fechaUTC.getTime()) ||
    fechaUTC.toISOString().slice(0, 10) !== horario.fecha ||
    !HORA_VALIDA.test(horario.horaInicio || '') ||
    !HORA_VALIDA.test(horario.horaFin || '') ||
    horario.horaInicio >= horario.horaFin
  ) {
    throw errorHttp(
      409,
      'No se pudo validar el horario de una sesión activa. No se modificó la disponibilidad.'
    );
  }
}

function obtenerHorariosActivos(sesion) {
  const horarios = [
    {
      fecha: sesion.fecha,
      horaInicio: sesion.horaInicio,
      horaFin: sesion.horaFin,
    },
  ];

  if (sesion.estado === 'horario-propuesto') {
    const propuesta = sesion.horarioAlternativo;

    if (!propuesta) {
      throw errorHttp(
        409,
        `No se pudo validar la propuesta de horario de la sesión ${sesion.codigo}.`
      );
    }

    horarios.push({
      fecha: propuesta.fecha,
      horaInicio: propuesta.horaInicio,
      horaFin: propuesta.horaFin,
    });
  }

  horarios.forEach(validarHorarioSesion);

  return horarios;
}

function diaDeFecha(fecha) {
  const fechaUTC = new Date(`${fecha}T12:00:00.000Z`);
  return DIAS_FECHA[fechaUTC.getUTCDay()];
}

function horarioCubierto(horario, bloques) {
  const dia = diaDeFecha(horario.fecha);
  const inicio = minutosDesdeHora(horario.horaInicio);
  const fin = minutosDesdeHora(horario.horaFin);

  const intervalos = bloques
    .filter((bloque) => bloque.dia === dia)
    .map((bloque) => ({
      inicio: minutosDesdeHora(bloque.horaInicio),
      fin: minutosDesdeHora(bloque.horaFin),
    }))
    .sort((a, b) => a.inicio - b.inicio);

  let cubiertoHasta = inicio;

  for (const intervalo of intervalos) {
    if (intervalo.fin <= cubiertoHasta) continue;
    if (intervalo.inicio > cubiertoHasta) return false;

    cubiertoHasta = Math.max(cubiertoHasta, intervalo.fin);

    if (cubiertoHasta >= fin) return true;
  }

  return false;
}

async function activarTutor(usuarioId, body) {
  validarObjeto(body);
  validarCampos(body, [
    'biografia',
    'modalidad',
    'sedePreferencia',
  ]);

  const datos = {
    biografia: validarTexto(body.biografia, 'biografia', 600),
    modalidad: body.modalidad === undefined
      ? 'ambas'
      : validarModalidad(body.modalidad),
    sedePreferencia: validarTexto(
      body.sedePreferencia,
      'sedePreferencia',
      120
    ),
    activo: true,
  };

  return repository.transaccion(async (transaction) => {
    const usuario = await repository.agregarRolTutor(
      usuarioId,
      transaction
    );

    if (!usuario) {
      throw errorHttp(404, 'Usuario no encontrado.');
    }

    const perfil = await repository.buscarPerfilTutor(
      usuarioId,
      transaction,
      true
    );

    if (perfil) {
      await repository.actualizarPerfilTutor(
        usuarioId,
        datos,
        transaction
      );
    } else {
      await repository.crearPerfilTutor(
        {
          tutorId: usuarioId,
          ...datos,
          promedio: 0,
          totalResenas: 0,
        },
        transaction
      );
    }

    return obtenerPerfilFormateado(usuarioId, transaction);
  });
}

async function obtenerMiPerfil(usuarioId) {
  const perfil = await obtenerPerfilFormateado(usuarioId);

  if (!perfil) {
    throw errorHttp(404, 'No tienes un perfil de tutor registrado.');
  }

  return perfil;
}

async function actualizarMiPerfil(usuarioId, body) {
  validarObjeto(body);
  validarCampos(body, [
    'biografia',
    'modalidad',
    'sedePreferencia',
    'activo',
  ]);

  const cambios = {};

  if (body.biografia !== undefined) {
    cambios.biografia = validarTexto(body.biografia, 'biografia', 600);
  }

  if (body.modalidad !== undefined) {
    cambios.modalidad = validarModalidad(body.modalidad);
  }

  if (body.sedePreferencia !== undefined) {
    cambios.sedePreferencia = validarTexto(
      body.sedePreferencia,
      'sedePreferencia',
      120
    );
  }

  if (body.activo !== undefined) {
    if (typeof body.activo !== 'boolean') {
      throw errorHttp(400, 'El campo activo debe ser verdadero o falso.');
    }

    cambios.activo = body.activo;
  }

  if (Object.keys(cambios).length === 0) {
    throw errorHttp(400, 'Indica al menos un campo para actualizar.');
  }

  return repository.transaccion(async (transaction) => {
    const perfil = await repository.buscarPerfilTutor(
      usuarioId,
      transaction,
      true
    );

    if (!perfil) {
      throw errorHttp(404, 'No tienes un perfil de tutor registrado.');
    }

    if (cambios.activo === true) {
      const biografia = cambios.biografia ?? perfil.biografia;
      const sede = cambios.sedePreferencia ?? perfil.sedePreferencia;

      if (!biografia?.trim() || !sede?.trim()) {
        throw errorHttp(
          400,
          'Completa tu biografía y sede antes de activar el perfil.'
        );
      }
    }

    await repository.actualizarPerfilTutor(
      usuarioId,
      cambios,
      transaction
    );

    return obtenerPerfilFormateado(usuarioId, transaction);
  });
}

async function listarCursos(usuarioId) {
  const perfil = await repository.buscarPerfilTutor(usuarioId);

  if (!perfil) {
    throw errorHttp(404, 'No tienes un perfil de tutor registrado.');
  }

  return repository.listarCursos(usuarioId);
}

async function crearCurso(usuarioId, body) {
  const datos = validarCurso(body);

  try {
    return await repository.transaccion(async (transaction) => {
      const perfil = await repository.buscarPerfilTutor(
        usuarioId,
        transaction
      );

      if (!perfil) {
        throw errorHttp(409, 'Primero debes activar tu perfil de tutor.');
      }

      const existente = await repository.buscarCurso(
        usuarioId,
        datos.codigo,
        transaction
      );

      if (existente) {
        throw errorHttp(
          409,
          'Ya existe un curso registrado con ese código.'
        );
      }

      return repository.crearCurso(
        {
          tutorId: usuarioId,
          ...datos,
        },
        transaction
      );
    });
  } catch (error) {
    if (esDuplicado(error)) {
      throw errorHttp(
        409,
        'Ya existe un curso registrado con ese código.'
      );
    }

    throw error;
  }
}

async function actualizarCurso(usuarioId, codigo, body) {
  const codigoOriginal = validarCodigoCurso(codigo);
  const cambios = validarCurso(body, true);

  try {
    return await repository.transaccion(async (transaction) => {
      const curso = await repository.buscarCurso(
        usuarioId,
        codigoOriginal,
        transaction,
        true
      );

      if (!curso) {
        throw errorHttp(404, 'No se encontró el curso indicado.');
      }

      const codigoNuevo = cambios.codigo ?? codigoOriginal;

      if (codigoNuevo !== codigoOriginal) {
        const duplicado = await repository.buscarCurso(
          usuarioId,
          codigoNuevo,
          transaction
        );

        if (duplicado) {
          throw errorHttp(
            409,
            'Ya existe un curso registrado con ese código.'
          );
        }
      }

      return repository.actualizarCurso(
        usuarioId,
        codigoOriginal,
        cambios,
        transaction
      );
    });
  } catch (error) {
    if (esDuplicado(error)) {
      throw errorHttp(
        409,
        'Ya existe un curso registrado con ese código.'
      );
    }

    throw error;
  }
}

async function eliminarCurso(usuarioId, codigo) {
  const codigoCurso = validarCodigoCurso(codigo);

  return repository.transaccion(async (transaction) => {
    const eliminado = await repository.eliminarCurso(
      usuarioId,
      codigoCurso,
      transaction
    );

    if (!eliminado) {
      throw errorHttp(404, 'No se encontró el curso indicado.');
    }

    return {
      mensaje: 'Curso eliminado correctamente.',
    };
  });
}

async function obtenerDisponibilidad(usuarioId) {
  const perfil = await repository.buscarPerfilTutor(usuarioId);

  if (!perfil) {
    throw errorHttp(404, 'No tienes un perfil de tutor registrado.');
  }

  return repository.listarDisponibilidad(usuarioId);
}

async function actualizarDisponibilidadRecurrente(usuarioId, body) {
  const bloques = validarBloquesRecurrentes(body);

  return repository.transaccionAgenda(async (transaction) => {
    const perfil = await repository.buscarPerfilTutor(
      usuarioId,
      transaction
    );

    if (!perfil) {
      throw errorHttp(404, 'No tienes un perfil de tutor registrado.');
    }

    const sesiones = await repository.listarSesionesActivas(
      usuarioId,
      transaction
    );

    for (const sesion of sesiones) {
      const horarios = obtenerHorariosActivos(sesion);

      for (const horario of horarios) {
        if (!horarioCubierto(horario, bloques)) {
          throw errorHttp(
            409,
            `No puedes modificar la disponibilidad porque la sesión ${sesion.codigo} utiliza un horario que dejaría de estar disponible.`
          );
        }
      }
    }

    return repository.reemplazarBloquesRecurrentes(
      usuarioId,
      bloques,
      transaction
    );
  });
}

async function crearExcepcion(usuarioId, body) {
  const datos = validarExcepcion(body);

  return repository.transaccionAgenda(async (transaction) => {
    const perfil = await repository.buscarPerfilTutor(
      usuarioId,
      transaction
    );

    if (!perfil) {
      throw errorHttp(404, 'No tienes un perfil de tutor registrado.');
    }

    const disponibilidad = await repository.listarDisponibilidad(
      usuarioId,
      transaction
    );

    const cruceExcepcion = disponibilidad.some((bloque) =>
      bloque.tipo === 'excepcion' &&
      bloque.fecha === datos.fecha &&
      hayCruce(
        datos.horaInicio,
        datos.horaFin,
        bloque.horaInicio,
        bloque.horaFin
      )
    );

    if (cruceExcepcion) {
      throw errorHttp(
        409,
        'Ya existe una excepción que se cruza con ese horario.'
      );
    }

    const sesiones = await repository.listarSesionesActivas(
      usuarioId,
      transaction
    );

    for (const sesion of sesiones) {
      const horarios = obtenerHorariosActivos(sesion);

      const horarioConflicto = horarios.find((horario) =>
        horario.fecha === datos.fecha &&
        hayCruce(
          datos.horaInicio,
          datos.horaFin,
          horario.horaInicio,
          horario.horaFin
        )
      );

      if (horarioConflicto) {
        const tipo = sesion.estado === 'programada'
          ? 'sesión programada'
          : sesion.estado === 'pendiente'
            ? 'solicitud pendiente'
            : 'propuesta de horario pendiente';

        throw errorHttp(
          409,
          `No puedes registrar la excepción porque coincide con una ${tipo} (${sesion.codigo}) de ${horarioConflicto.horaInicio} a ${horarioConflicto.horaFin}.`
        );
      }
    }

    return repository.crearExcepcion(
      {
        tutorId: usuarioId,
        tipo: 'excepcion',
        dia: datos.dia,
        horaInicio: datos.horaInicio,
        horaFin: datos.horaFin,
        fecha: datos.fecha,
        estado: 'no-disponible',
      },
      transaction
    );
  });
}

async function eliminarExcepcion(usuarioId, id) {
  const idExcepcion = validarIdExcepcion(id);

  return repository.transaccionAgenda(async (transaction) => {
    const eliminada = await repository.eliminarExcepcion(
      usuarioId,
      idExcepcion,
      transaction
    );

    if (!eliminada) {
      throw errorHttp(404, 'No se encontró la excepción indicada.');
    }

    return {
      mensaje: 'Excepción eliminada correctamente.',
    };
  });
}

export default {
  activarTutor,
  obtenerMiPerfil,
  actualizarMiPerfil,
  listarCursos,
  crearCurso,
  actualizarCurso,
  eliminarCurso,
  obtenerDisponibilidad,
  actualizarDisponibilidadRecurrente,
  crearExcepcion,
  eliminarExcepcion,
};
