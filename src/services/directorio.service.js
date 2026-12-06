import repository from '../repositories/directorio.repository.js';
import errorHttp from '../utils/errorHttp.js';

const DESFASE_LIMA_MS = 5 * 60 * 60 * 1000;
const UN_DIA_MS = 24 * 60 * 60 * 1000;

const MODALIDADES_VALIDAS = ['presencial', 'remota', 'ambas'];
const DIAS_FILTRO_VALIDOS = [
  'lunes',
  'martes',
  'miercoles',
  'jueves',
  'viernes',
  'sabado',
];
const DIAS_SEMANA = [
  'lunes',
  'martes',
  'miercoles',
  'jueves',
  'viernes',
  'sabado',
  'domingo',
];
const ETIQUETAS_DIA = {
  lunes: 'Lun',
  martes: 'Mar',
  miercoles: 'Mié',
  jueves: 'Jue',
  viernes: 'Vie',
  sabado: 'Sáb',
  domingo: 'Dom',
};
const ORDENES_VALIDOS = ['promedio', 'nombre', 'cursos', 'disponibilidad'];

const collatorEs = new Intl.Collator('es', { sensitivity: 'base' });

function normalizarTexto(valor = '') {
  return String(valor)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function cadenaOpcional(valor, campo, maximo) {
  if (valor === undefined) return '';
  if (typeof valor !== 'string') {
    throw errorHttp(400, `El parámetro ${campo} debe ser una cadena de texto.`);
  }
  const limpio = valor.trim();
  if (limpio.length > maximo) {
    throw errorHttp(
      400,
      `El parámetro ${campo} no debe superar los ${maximo} caracteres.`
    );
  }
  return limpio;
}

function enteroEnRango(valor, campo, defecto, minimo, maximo) {
  if (valor === undefined || valor === '') return defecto;
  if (typeof valor !== 'string' || !/^-?\d+$/.test(valor.trim())) {
    throw errorHttp(400, `El parámetro ${campo} debe ser un número entero.`);
  }
  const numero = Number(valor.trim());
  if (!Number.isSafeInteger(numero) || numero < minimo || numero > maximo) {
    throw errorHttp(
      400,
      `El parámetro ${campo} debe estar entre ${minimo} y ${maximo}.`
    );
  }
  return numero;
}

function validarFiltrosListado(query = {}) {
  const busqueda = cadenaOpcional(query.busqueda, 'busqueda', 100);
  const curso = cadenaOpcional(query.curso, 'curso', 100);
  const carrera = cadenaOpcional(query.carrera, 'carrera', 120);
  const modalidad = cadenaOpcional(query.modalidad, 'modalidad', 20);
  const dia = cadenaOpcional(query.dia, 'dia', 20);
  const orden = cadenaOpcional(query.orden, 'orden', 20) || 'promedio';

  if (modalidad && !MODALIDADES_VALIDAS.includes(modalidad)) {
    throw errorHttp(
      400,
      'Modalidad inválida. Valores permitidos: presencial, remota o ambas.'
    );
  }
  if (dia && !DIAS_FILTRO_VALIDOS.includes(dia)) {
    throw errorHttp(
      400,
      'Día inválido. Valores permitidos: lunes, martes, miercoles, jueves, viernes o sabado.'
    );
  }
  if (!ORDENES_VALIDOS.includes(orden)) {
    throw errorHttp(
      400,
      'Orden inválido. Valores permitidos: promedio, nombre, cursos o disponibilidad.'
    );
  }

  const page = enteroEnRango(query.page, 'page', 1, 1, 10000);
  const limit = enteroEnRango(query.limit, 'limit', 8, 1, 50);

  return { busqueda, curso, carrera, modalidad, dia, orden, page, limit };
}

function nombreCompleto(tutor) {
  return `${tutor.nombres ?? ''} ${tutor.apellidos ?? ''}`.trim();
}

function formatearTutorPublico(registro) {
  const usuario = registro.usuario || {};
  const fotoUrl = usuario.fotoUrl || registro.fotoUrl || null;

  return {
    id: usuario.id || registro.tutorId,
    nombres: usuario.nombres || '',
    apellidos: usuario.apellidos || '',
    carrera: usuario.carrera || null,
    ciclo: usuario.ciclo ?? null,
    fotoUrl,
    rol: Array.isArray(usuario.rol) ? usuario.rol : ['tutor'],
    perfilTutor: {
      activo: Boolean(registro.activo),
      biografia: registro.biografia ?? '',
      modalidad: registro.modalidad || 'remota',
      sedePreferencia: registro.sedePreferencia ?? null,
      promedio: Number(registro.promedio ?? 0),
      totalResenas: Number(registro.totalResenas ?? 0),
      publicadoDesde: registro.publicadoDesde ?? null,
      fotoUrl: registro.fotoUrl || fotoUrl,
      cursos: Array.isArray(registro.cursos) ? registro.cursos : [],
    },
  };
}

function construirOpciones(registros) {
  const carreras = new Set();
  const mapaCursos = new Map();
  const modalidades = new Set();
  const dias = new Set();

  for (const registro of registros) {
    const usuario = registro.usuario || {};
    if (usuario.carrera) carreras.add(usuario.carrera);
    if (registro.modalidad) modalidades.add(registro.modalidad);

    for (const curso of registro.cursos ?? []) {
      if (curso.codigo && !mapaCursos.has(curso.codigo)) {
        mapaCursos.set(curso.codigo, {
          codigo: curso.codigo,
          nombre: curso.nombre || curso.codigo,
        });
      }
    }

    for (const bloque of registro.disponibilidad ?? []) {
      if (
        bloque.tipo === 'recurrente' &&
        bloque.estado === 'libre' &&
        DIAS_FILTRO_VALIDOS.includes(bloque.dia)
      ) {
        dias.add(bloque.dia);
      }
    }
  }

  return {
    carreras: [...carreras].sort((a, b) => collatorEs.compare(a, b)),
    cursos: [...mapaCursos.values()].sort((a, b) =>
      collatorEs.compare(a.codigo, b.codigo)
    ),
    modalidades: [...modalidades].sort((a, b) => collatorEs.compare(a, b)),
    dias: DIAS_FILTRO_VALIDOS.filter((dia) => dias.has(dia)),
  };
}

function fechaLimaDesdeMs(ms = Date.now()) {
  return new Date(ms - DESFASE_LIMA_MS);
}

function msLimaDesdeComponentes(anio, mesCero, dia, hora = 0, minuto = 0) {
  return Date.UTC(anio, mesCero, dia, hora + 5, minuto, 0, 0);
}

function formatearISO(fechaUTC) {
  const anio = fechaUTC.getUTCFullYear();
  const mes = String(fechaUTC.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(fechaUTC.getUTCDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function formatearVisible(fechaUTC) {
  const anio = fechaUTC.getUTCFullYear();
  const mes = String(fechaUTC.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(fechaUTC.getUTCDate()).padStart(2, '0');
  return `${dia}/${mes}/${anio}`;
}

function parsearFechaISO(valor, campo) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor.trim())) {
    throw errorHttp(
      400,
      `El parámetro ${campo} debe tener formato YYYY-MM-DD.`
    );
  }
  const [anio, mes, dia] = valor.trim().split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    throw errorHttp(400, `La fecha ${campo} no es válida.`);
  }
  return fecha;
}

function obtenerProximaDisponibilidad(disponibilidad, ahoraMs = Date.now()) {
  const ahoraLima = fechaLimaDesdeMs(ahoraMs);
  const indiceHoy = (ahoraLima.getUTCDay() + 6) % 7;
  let proxima = Infinity;

  for (const bloque of disponibilidad ?? []) {
    if (bloque.tipo !== 'recurrente' || bloque.estado !== 'libre') continue;
    const indiceDia = DIAS_SEMANA.indexOf(bloque.dia);
    if (indiceDia === -1) continue;

    const diferencia = (indiceDia - indiceHoy + 7) % 7;
    const [hora, minuto] = String(bloque.horaInicio || '08:00')
      .split(':')
      .map(Number);

    let candidatoMs = msLimaDesdeComponentes(
      ahoraLima.getUTCFullYear(),
      ahoraLima.getUTCMonth(),
      ahoraLima.getUTCDate() + diferencia,
      hora,
      minuto
    );

    if (candidatoMs <= ahoraMs) {
      candidatoMs += 7 * UN_DIA_MS;
    }

    if (candidatoMs < proxima) {
      proxima = candidatoMs;
    }
  }

  return proxima;
}

function coincideFiltros(registro, filtros) {
  const usuario = registro.usuario || {};
  const cursos = registro.cursos ?? [];
  const disponibilidad = registro.disponibilidad ?? [];

  if (filtros.busqueda) {
    const consulta = normalizarTexto(filtros.busqueda);
    const textoTutor = normalizarTexto(
      [
        `${usuario.nombres ?? ''} ${usuario.apellidos ?? ''}`.trim(),
        usuario.carrera,
        ...cursos.flatMap((c) => [c.codigo, c.nombre]),
      ]
        .filter(Boolean)
        .join(' ')
    );
    if (!textoTutor.includes(consulta)) return false;
  }

  if (filtros.carrera && usuario.carrera !== filtros.carrera) {
    return false;
  }

  if (filtros.curso) {
    const cursoBuscado = normalizarTexto(filtros.curso);
    const tieneCurso = cursos.some(
      (c) =>
        normalizarTexto(c.codigo).includes(cursoBuscado) ||
        normalizarTexto(c.nombre).includes(cursoBuscado)
    );
    if (!tieneCurso) return false;
  }

  if (filtros.modalidad) {
    const mod = registro.modalidad;
    const coincide =
      mod === filtros.modalidad ||
      ((filtros.modalidad === 'remota' || filtros.modalidad === 'presencial') &&
        mod === 'ambas');
    if (!coincide) return false;
  }

  if (filtros.dia) {
    const tieneDia = disponibilidad.some(
      (bloque) =>
        bloque.tipo === 'recurrente' &&
        bloque.estado === 'libre' &&
        bloque.dia === filtros.dia
    );
    if (!tieneDia) return false;
  }

  return true;
}

function ordenarRegistros(registros, orden, ahoraMs = Date.now()) {
  const copia = [...registros];

  copia.sort((a, b) => {
    const nombreA = `${a.usuario?.nombres ?? ''} ${a.usuario?.apellidos ?? ''}`.trim();
    const nombreB = `${b.usuario?.nombres ?? ''} ${b.usuario?.apellidos ?? ''}`.trim();

    if (orden === 'promedio') {
      const diff = Number(b.promedio ?? 0) - Number(a.promedio ?? 0);
      return diff || collatorEs.compare(nombreA, nombreB);
    }

    if (orden === 'cursos') {
      const diff = (b.cursos?.length ?? 0) - (a.cursos?.length ?? 0);
      return diff || collatorEs.compare(nombreA, nombreB);
    }

    if (orden === 'disponibilidad') {
      const proxA = obtenerProximaDisponibilidad(a.disponibilidad, ahoraMs);
      const proxB = obtenerProximaDisponibilidad(b.disponibilidad, ahoraMs);
      if (proxA !== proxB) return proxA - proxB;
      return collatorEs.compare(nombreA, nombreB);
    }

    return collatorEs.compare(nombreA, nombreB);
  });

  return copia;
}

async function listarTutores(query) {
  const filtros = validarFiltrosListado(query);
  const activos = await repository.listarTutoresActivos();
  const opciones = construirOpciones(activos);

  const filtrados = activos.filter((registro) =>
    coincideFiltros(registro, filtros)
  );
  const ordenados = ordenarRegistros(filtrados, filtros.orden);

  const total = ordenados.length;
  const totalPaginas = Math.ceil(total / filtros.limit);
  const inicio = (filtros.page - 1) * filtros.limit;
  const items = ordenados
    .slice(inicio, inicio + filtros.limit)
    .map(formatearTutorPublico);

  return {
    items,
    paginacion: {
      total,
      page: filtros.page,
      limit: filtros.limit,
      totalPaginas,
    },
    opciones,
  };
}

async function obtenerTutor(tutorId) {
  if (typeof tutorId !== 'string' || !tutorId.trim() || tutorId.trim().length > 50) {
    throw errorHttp(400, 'El identificador del tutor no es válido.');
  }

  const perfil = await repository.obtenerTutorPublicoPorId(tutorId.trim());
  if (!perfil) {
    throw errorHttp(404, 'Tutor no encontrado.');
  }

  return formatearTutorPublico(perfil);
}

function resolverDiasRango(query = {}, ahoraMs = Date.now()) {
  const tieneSemana = query.semana !== undefined && query.semana !== '';
  const tieneDesde = query.desde !== undefined && query.desde !== '';
  const tieneHasta = query.hasta !== undefined && query.hasta !== '';

  if (tieneSemana && (tieneDesde || tieneHasta)) {
    throw errorHttp(
      400,
      'Indica únicamente semana o el par desde/hasta, no ambos.'
    );
  }

  const fechas = [];

  if (tieneDesde || tieneHasta) {
    if (!tieneDesde || !tieneHasta) {
      throw errorHttp(
        400,
        'Los parámetros desde y hasta deben enviarse juntos.'
      );
    }
    const fechaDesde = parsearFechaISO(query.desde, 'desde');
    const fechaHasta = parsearFechaISO(query.hasta, 'hasta');
    const diasDiferencia = Math.round(
      (fechaHasta.getTime() - fechaDesde.getTime()) / UN_DIA_MS
    );

    if (diasDiferencia < 0 || diasDiferencia > 6) {
      throw errorHttp(
        400,
        'El rango desde/hasta debe cubrir entre 1 y 7 días consecutivos.'
      );
    }

    for (let i = 0; i <= diasDiferencia; i++) {
      fechas.push(new Date(fechaDesde.getTime() + i * UN_DIA_MS));
    }
  } else {
    const semana = enteroEnRango(query.semana, 'semana', 0, -520, 520);
    const ahoraLima = fechaLimaDesdeMs(ahoraMs);
    const indiceHoy = (ahoraLima.getUTCDay() + 6) % 7;
    const lunesUTC = new Date(
      Date.UTC(
        ahoraLima.getUTCFullYear(),
        ahoraLima.getUTCMonth(),
        ahoraLima.getUTCDate() - indiceHoy + semana * 7
      )
    );

    for (let i = 0; i < 6; i++) {
      fechas.push(new Date(lunesUTC.getTime() + i * UN_DIA_MS));
    }
  }

  return fechas.map((fechaUTC) => {
    const clave = DIAS_SEMANA[(fechaUTC.getUTCDay() + 6) % 7];
    return {
      clave,
      etiqueta: ETIQUETAS_DIA[clave],
      fechaISO: formatearISO(fechaUTC),
      fechaNum: fechaUTC.getUTCDate(),
      fechaCompleta: formatearVisible(fechaUTC),
    };
  });
}

function generarHoras(bloquesTutor) {
  const horas = new Set();

  for (const bloque of bloquesTutor) {
    if (bloque.tipo !== 'recurrente') continue;
    const inicio = Number(String(bloque.horaInicio).slice(0, 2));
    const fin = Number(String(bloque.horaFin).slice(0, 2));
    if (Number.isNaN(inicio) || Number.isNaN(fin)) continue;

    for (let hora = inicio; hora < fin; hora++) {
      horas.add(`${String(hora).padStart(2, '0')}:00`);
    }
  }

  return [...horas].sort().map((hora) => {
    const inicio = Number(hora.slice(0, 2));
    return {
      hora,
      fin: `${String(inicio + 1).padStart(2, '0')}:00`,
    };
  });
}

function haySolapamiento(inicioA, finA, inicioB, finB) {
  return inicioA < finB && finA > inicioB;
}

async function obtenerDisponibilidadSemanal(tutorId, query = {}) {
  const tutor = await obtenerTutor(tutorId);
  const ahoraMs = Date.now();
  const dias = resolverDiasRango(query, ahoraMs);
  const desde = dias[0].fechaISO;
  const hasta = dias[dias.length - 1].fechaISO;

  const [bloquesTutor, sesionesActivas] = await Promise.all([
    repository.listarBloquesTutor(tutor.id),
    repository.listarSesionesActivasEnRango(tutor.id, desde, hasta),
  ]);

  const horas = generarHoras(bloquesTutor);
  const recurrentes = bloquesTutor.filter((b) => b.tipo === 'recurrente');
  const excepciones = bloquesTutor.filter((b) => b.tipo === 'excepcion');

  const bloques = [];
  let tieneBloquesLibres = false;

  for (const fila of horas) {
    for (const dia of dias) {
      const esRecurrenteLibre = recurrentes.some(
        (b) =>
          b.dia === dia.clave &&
          b.estado === 'libre' &&
          fila.hora >= b.horaInicio &&
          fila.fin <= b.horaFin
      );

      let estado = null;
      if (esRecurrenteLibre) {
        const sesionOcupada = sesionesActivas.find(
          (s) =>
            s.fecha === dia.fechaISO &&
            haySolapamiento(fila.hora, fila.fin, s.horaInicio, s.horaFin)
        );
        const excepcion = excepciones.find(
          (e) =>
            e.fecha === dia.fechaISO &&
            haySolapamiento(fila.hora, fila.fin, e.horaInicio, e.horaFin)
        );

        if (sesionOcupada) {
          estado = 'ocupado';
        } else if (excepcion) {
          estado = excepcion.estado === 'ocupado' ? 'ocupado' : 'no-disponible';
        } else {
          estado = 'libre';
          tieneBloquesLibres = true;
        }
      }

      const [anio, mes, diaNum] = dia.fechaISO.split('-').map(Number);
      const horaNum = Number(fila.hora.slice(0, 2));
      const inicioBloqueMs = msLimaDesdeComponentes(
        anio,
        mes - 1,
        diaNum,
        horaNum,
        0
      );

      bloques.push({
        dia: dia.clave,
        fecha: dia.fechaISO,
        horaInicio: fila.hora,
        horaFin: fila.fin,
        estado,
        vencido: inicioBloqueMs <= ahoraMs,
      });
    }
  }

  return {
    tutorId: tutor.id,
    rango: `${dias[0].fechaCompleta} — ${dias[dias.length - 1].fechaCompleta}`,
    desde,
    hasta,
    tieneHorariosRegistrados: horas.length > 0,
    tieneBloquesLibres,
    dias,
    horas,
    bloques,
  };
}

export default {
  listarTutores,
  obtenerTutor,
  obtenerDisponibilidadSemanal,
  normalizarTexto,
  nombreCompleto,
};
