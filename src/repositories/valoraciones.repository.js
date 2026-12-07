import { col, fn, Op } from 'sequelize';
import { CursoTutor, PerfilTutor, Sesion, Usuario, Valoracion } from '../models/relaciones.js';
import RepositoryBase from './RepositoryBase.js';

const ordenReciente = [['createdAt', 'DESC'], ['id', 'DESC']];
const personasPublicas = ['id', 'nombres', 'apellidos', 'carrera', 'ciclo', 'fotoUrl'];
const cursosPublicos = { model: CursoTutor, as: 'cursos', attributes: ['codigo', 'nombre'] };

class ValoracionesRepository extends RepositoryBase {
  listarDelAutor(autorId, curso) {
    return this.findAll({
      where: { autorId },
      include: [{
        model: Sesion,
        as: 'sesion',
        attributes: ['codigo', 'curso'],
        required: true,
        where: curso ? { curso: { codigo: curso } } : undefined,
        include: [{ model: Usuario, as: 'tutor', attributes: personasPublicas }],
      }],
      order: ordenReciente,
    });
  }

  listarDelTutor(tutorId) {
    return this.findAll({
      attributes: ['id', 'puntaje', 'aspectos', 'comentario', 'createdAt'],
      include: [
        { model: Sesion, as: 'sesion', attributes: ['curso'], where: { tutorId } },
        { model: Usuario, as: 'autor', attributes: ['nombres', 'apellidos'] },
      ],
      order: ordenReciente,
    });
  }

  perfilParaResenas(tutorId, propio) {
    return PerfilTutor.findOne({
      where: propio ? { tutorId } : { tutorId, activo: true },
      attributes: ['tutorId', 'modalidad', 'fotoUrl'],
      include: [
        {
          model: Usuario,
          as: 'usuario',
          attributes: personasPublicas,
          where: { estado: 'activo', rol: { [Op.contains]: ['tutor'] } },
        },
        cursosPublicos,
      ],
    });
  }

  async perfilesDelCurso(curso, carrera) {
    const inscritos = await CursoTutor.findAll({
      where: { codigo: curso }, attributes: ['tutorId'],
    });
    return PerfilTutor.findAll({
      where: { activo: true, tutorId: inscritos.map(({ tutorId }) => tutorId) },
      attributes: ['tutorId', 'modalidad', 'fotoUrl'],
      include: [
        {
          model: Usuario,
          as: 'usuario',
          attributes: personasPublicas,
          where: { estado: 'activo', rol: { [Op.contains]: ['tutor'] }, ...carrera },
        },
        cursosPublicos,
      ],
    });
  }

  resumenPorTutor(tutorIds) {
    return this.findAll({
      attributes: [
        [col('sesion.tutorId'), 'tutorId'],
        [fn('AVG', col('Valoracion.puntaje')), 'promedio'],
        [fn('COUNT', col('Valoracion.id')), 'totalResenas'],
      ],
      include: [{
        model: Sesion,
        as: 'sesion',
        attributes: [],
        where: { tutorId: tutorIds },
      }],
      group: [col('sesion.tutorId')],
      raw: true,
    });
  }
}

export default new ValoracionesRepository(Valoracion);
