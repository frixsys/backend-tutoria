import { Op } from 'sequelize';
import sequelize from '../config/database.js';
import {
  BloqueDisponibilidad,
  CursoTutor,
  PerfilTutor,
  Sesion,
  Usuario,
} from '../models/relaciones.js';
import { RepositoryBase } from './RepositoryBase.js';

const CLAVE_BLOQUEO_AGENDA = 4001;

class TutoresRepository extends RepositoryBase {
  constructor() {
    super(PerfilTutor);
  }

  async transaccion(callback) {
    return this.transaccionAgenda(callback);
  }

  async transaccionAgenda(callback) {
    return sequelize.transaction(async (transaction) => {
      await sequelize.query('SELECT pg_advisory_xact_lock(:clave)', {
        replacements: { clave: CLAVE_BLOQUEO_AGENDA },
        transaction,
      });

      return callback(transaction);
    });
  }

  async buscarUsuario(usuarioId, transaction, bloquear = false) {
    const opciones = {};

    if (transaction) {
      opciones.transaction = transaction;
      if (bloquear) opciones.lock = transaction.LOCK.UPDATE;
    }

    return Usuario.findByPk(usuarioId, opciones);
  }

  async agregarRolTutor(usuarioId, transaction) {
    const usuario = await this.buscarUsuario(usuarioId, transaction, true);

    if (!usuario) return null;

    const rolesActuales = Array.isArray(usuario.rol) ? usuario.rol : [];

    if (!rolesActuales.includes('tutor')) {
      await usuario.update(
        { rol: [...rolesActuales, 'tutor'] },
        { transaction }
      );
    }

    return usuario;
  }

  async buscarPerfilTutor(tutorId, transaction, bloquear = false) {
    const opciones = { where: { tutorId } };

    if (transaction) {
      opciones.transaction = transaction;
      if (bloquear) opciones.lock = transaction.LOCK.UPDATE;
    }

    return PerfilTutor.findOne(opciones);
  }

  async crearPerfilTutor(datos, transaction) {
    return PerfilTutor.create(datos, { transaction });
  }

  async actualizarPerfilTutor(tutorId, cambios, transaction) {
    const perfil = await this.buscarPerfilTutor(
      tutorId,
      transaction,
      true
    );

    if (!perfil) return null;

    await perfil.update(cambios, { transaction });

    return perfil;
  }

  async obtenerPerfilCompleto(tutorId, transaction) {
    const perfil = await PerfilTutor.findOne({
      where: { tutorId },
      attributes: [
        'id',
        'tutorId',
        'activo',
        'biografia',
        'modalidad',
        'sedePreferencia',
        'promedio',
        'totalResenas',
        'publicadoDesde',
        'fotoUrl',
      ],
      include: [
        {
          model: Usuario,
          as: 'usuario',
          attributes: [
            'id',
            'nombres',
            'apellidos',
            'carrera',
            'ciclo',
            'fotoUrl',
            'rol',
          ],
          required: true,
        },
        {
          model: CursoTutor,
          as: 'cursos',
          attributes: ['codigo', 'nombre', 'nivel', 'experiencia'],
          separate: true,
          order: [['id', 'ASC']],
        },
      ],
      transaction,
    });

    if (!perfil) return null;

    const datos = perfil.get({ plain: true });

    datos.disponibilidad = await this.listarDisponibilidad(
      tutorId,
      transaction
    );

    return datos;
  }

  async listarCursos(tutorId, transaction) {
    return CursoTutor.findAll({
      where: { tutorId },
      attributes: [
        'id',
        'tutorId',
        'codigo',
        'nombre',
        'nivel',
        'experiencia',
      ],
      order: [['codigo', 'ASC']],
      transaction,
    });
  }

  async buscarCurso(tutorId, codigo, transaction, bloquear = false) {
    const opciones = { where: { tutorId, codigo } };

    if (transaction) {
      opciones.transaction = transaction;
      if (bloquear) opciones.lock = transaction.LOCK.UPDATE;
    }

    return CursoTutor.findOne(opciones);
  }

  async crearCurso(datos, transaction) {
    return CursoTutor.create(datos, { transaction });
  }

  async actualizarCurso(tutorId, codigo, cambios, transaction) {
    const curso = await this.buscarCurso(
      tutorId,
      codigo,
      transaction,
      true
    );

    if (!curso) return null;

    await curso.update(cambios, { transaction });

    return curso;
  }

  async eliminarCurso(tutorId, codigo, transaction) {
    const curso = await this.buscarCurso(
      tutorId,
      codigo,
      transaction,
      true
    );

    if (!curso) return false;

    await curso.destroy({ transaction });

    return true;
  }

  async listarDisponibilidad(tutorId, transaction) {
    return BloqueDisponibilidad.findAll({
      where: { tutorId },
      attributes: [
        'id',
        'tutorId',
        'tipo',
        'dia',
        'horaInicio',
        'horaFin',
        'fecha',
        'estado',
      ],
      order: [
        ['tipo', 'ASC'],
        ['dia', 'ASC'],
        ['fecha', 'ASC'],
        ['horaInicio', 'ASC'],
      ],
      transaction,
    });
  }

  async reemplazarBloquesRecurrentes(tutorId, bloques, transaction) {
    await BloqueDisponibilidad.destroy({
      where: {
        tutorId,
        tipo: 'recurrente',
      },
      transaction,
    });

    if (bloques.length > 0) {
      await BloqueDisponibilidad.bulkCreate(
        bloques.map((bloque) => ({
          tutorId,
          tipo: 'recurrente',
          dia: bloque.dia,
          horaInicio: bloque.horaInicio,
          horaFin: bloque.horaFin,
          fecha: null,
          estado: 'libre',
        })),
        { transaction }
      );
    }

    return this.listarDisponibilidad(tutorId, transaction);
  }

  async crearExcepcion(datos, transaction) {
    return BloqueDisponibilidad.create(datos, { transaction });
  }

  async buscarExcepcion(tutorId, id, transaction, bloquear = false) {
    const opciones = {
      where: {
        id,
        tutorId,
        tipo: 'excepcion',
      },
    };

    if (transaction) {
      opciones.transaction = transaction;
      if (bloquear) opciones.lock = transaction.LOCK.UPDATE;
    }

    return BloqueDisponibilidad.findOne(opciones);
  }

  async eliminarExcepcion(tutorId, id, transaction) {
    const excepcion = await this.buscarExcepcion(
      tutorId,
      id,
      transaction,
      true
    );

    if (!excepcion) return false;

    await excepcion.destroy({ transaction });

    return true;
  }

  async listarSesionesActivas(tutorId, transaction) {
    return Sesion.findAll({
      where: {
        tutorId,
        estado: {
          [Op.in]: ['pendiente', 'programada', 'horario-propuesto'],
        },
      },
      attributes: [
        'codigo',
        'fecha',
        'horaInicio',
        'horaFin',
        'estado',
        'horarioAlternativo',
      ],
      order: [
        ['fecha', 'ASC'],
        ['horaInicio', 'ASC'],
      ],
      raw: true,
      transaction,
    });
  }
}

export default new TutoresRepository();
