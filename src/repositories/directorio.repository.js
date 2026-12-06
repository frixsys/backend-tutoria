import { Op } from 'sequelize';
import {
  BloqueDisponibilidad,
  CursoTutor,
  PerfilTutor,
  Sesion,
  Usuario,
} from '../models/relaciones.js';
import RepositoryBase from './RepositoryBase.js';

const ATRIBUTOS_USUARIO_PUBLICOS = [
  'id',
  'nombres',
  'apellidos',
  'carrera',
  'ciclo',
  'fotoUrl',
  'rol',
];

const ATRIBUTOS_PERFIL_PUBLICOS = [
  'tutorId',
  'activo',
  'biografia',
  'modalidad',
  'sedePreferencia',
  'promedio',
  'totalResenas',
  'publicadoDesde',
  'fotoUrl',
];

const ATRIBUTOS_CURSO_PUBLICOS = ['codigo', 'nombre', 'nivel', 'experiencia'];

const ATRIBUTOS_DISPONIBILIDAD = [
  'id',
  'tutorId',
  'tipo',
  'dia',
  'horaInicio',
  'horaFin',
  'fecha',
  'estado',
];

const ESTADOS_SESION_OCUPADA = ['programada', 'pendiente', 'horario-propuesto'];

/**
 * Repositorio de solo lectura para el Directorio de Tutores (HU-3).
 * Excluye explícitamente credenciales y datos de contacto privados.
 */
class DirectorioRepository extends RepositoryBase {
  constructor() {
    super(PerfilTutor);
  }

  /**
   * Lista todos los perfiles de tutor activos pertenecientes a usuarios activos con rol `tutor`,
   * incluyendo sus cursos y bloques de disponibilidad sin consultas N+1.
   */
  async listarTutoresActivos() {
    const perfiles = await this.findAll({
      where: { activo: true },
      attributes: ATRIBUTOS_PERFIL_PUBLICOS,
      include: [
        {
          model: Usuario,
          as: 'usuario',
          attributes: ATRIBUTOS_USUARIO_PUBLICOS,
          where: {
            estado: 'activo',
            rol: { [Op.contains]: ['tutor'] },
          },
          required: true,
        },
        {
          model: CursoTutor,
          as: 'cursos',
          attributes: ATRIBUTOS_CURSO_PUBLICOS,
          separate: true,
          order: [['id', 'ASC']],
        },
      ],
    });

    if (!perfiles.length) return [];

    const tutorIds = perfiles.map((perfil) => perfil.tutorId);
    const bloques = await BloqueDisponibilidad.findAll({
      where: { tutorId: tutorIds },
      attributes: ATRIBUTOS_DISPONIBILIDAD,
      order: [['id', 'ASC']],
    });

    const bloquesPorTutor = new Map();
    for (const bloque of bloques) {
      const lista = bloquesPorTutor.get(bloque.tutorId) || [];
      lista.push(bloque.get({ plain: true }));
      bloquesPorTutor.set(bloque.tutorId, lista);
    }

    return perfiles.map((perfil) => {
      const plano = perfil.get({ plain: true });
      return {
        ...plano,
        disponibilidad: bloquesPorTutor.get(plano.tutorId) || [],
      };
    });
  }

  /**
   * Obtiene la ficha pública de un tutor activo por su ID.
   * Retorna `null` si no existe, está inactivo o su cuenta no está activa.
   */
  async obtenerTutorPublicoPorId(tutorId) {
    const perfil = await this.findOneWhere(
      { tutorId, activo: true },
      {
        attributes: ATRIBUTOS_PERFIL_PUBLICOS,
        include: [
          {
            model: Usuario,
            as: 'usuario',
            attributes: ATRIBUTOS_USUARIO_PUBLICOS,
            where: {
              estado: 'activo',
              rol: { [Op.contains]: ['tutor'] },
            },
            required: true,
          },
          {
            model: CursoTutor,
            as: 'cursos',
            attributes: ATRIBUTOS_CURSO_PUBLICOS,
            separate: true,
            order: [['id', 'ASC']],
          },
        ],
      }
    );

    return perfil ? perfil.get({ plain: true }) : null;
  }

  /**
   * Obtiene los bloques recurrentes y excepciones registrados para un tutor.
   */
  async listarBloquesTutor(tutorId) {
    const bloques = await BloqueDisponibilidad.findAll({
      where: { tutorId },
      attributes: ATRIBUTOS_DISPONIBILIDAD,
      order: [['id', 'ASC']],
    });
    return bloques.map((bloque) => bloque.get({ plain: true }));
  }

  /**
   * Consulta sesiones activas del tutor en un rango de fechas [desde, hasta]
   * cuando el esquema de `Sesion` ya incluye columnas de agenda (HU-4).
   */
  async listarSesionesActivasEnRango(tutorId, desde, hasta) {
    const attrs = Sesion.rawAttributes || {};
    if (!attrs.fecha || !attrs.horaInicio || !attrs.horaFin) {
      return [];
    }

    const sesiones = await Sesion.findAll({
      where: {
        tutorId,
        estado: { [Op.in]: ESTADOS_SESION_OCUPADA },
        fecha: { [Op.between]: [desde, hasta] },
      },
      attributes: ['codigo', 'fecha', 'horaInicio', 'horaFin', 'estado'],
      order: [
        ['fecha', 'ASC'],
        ['horaInicio', 'ASC'],
      ],
    });

    return sesiones.map((sesion) => sesion.get({ plain: true }));
  }
}

export default new DirectorioRepository();
