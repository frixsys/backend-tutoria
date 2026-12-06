import { Op } from 'sequelize';
import { CierreSesion, MaterialSesion, Sesion, Usuario } from '../models/relaciones.js';
import RepositoryBase from './RepositoryBase.js';

const personas = ['id', 'nombres', 'apellidos'];
const incluirDetalle = [
  { model: Usuario, as: 'tutor', attributes: personas },
  { model: Usuario, as: 'estudiante', attributes: personas },
  { model: CierreSesion, as: 'cierre' },
  {
    model: MaterialSesion, as: 'materiales', separate: true,
    attributes: ['id', 'titulo', 'url', 'descripcion', 'sesionCodigo'],
    order: [['createdAt', 'ASC'], ['id', 'ASC']],
  },
];

function condiciones(participante, { curso, desde, hasta, estado }) {
  return {
    ...participante,
    fecha: {
      [Op.ne]: null,
      ...(desde && { [Op.gte]: desde }),
      ...(hasta && { [Op.lte]: hasta }),
    },
    ...(curso && { curso: { codigo: curso } }),
    ...(estado && { estado }),
  };
}

class Hu5Repository extends RepositoryBase {
  listar(participante, filtros) {
    return this.findAll({
      where: condiciones(participante, filtros),
      include: incluirDetalle,
      order: [['fecha', 'DESC'], ['horaInicio', 'DESC'], ['codigo', 'ASC']],
    });
  }

  detalle(codigo, participante, transaction) {
    return this.findOneWhere({ codigo, ...participante }, { include: incluirDetalle, transaction });
  }

  bloquearSesion(codigo, tutorId, transaction) {
    return this.findOneWhere({ codigo, tutorId }, { transaction, lock: transaction.LOCK.UPDATE });
  }

  buscarCierre(codigo, transaction) {
    return CierreSesion.findByPk(codigo, { transaction });
  }

  guardarCierre(datos, transaction) {
    return CierreSesion.upsert(datos, { transaction });
  }

  actualizarSesion(sesion, datos, transaction) {
    return sesion.update(datos, { transaction });
  }

  crearMaterial(sesionCodigo, datos, transaction) {
    return MaterialSesion.create({ ...datos, sesionCodigo }, { transaction });
  }

  async modificarMaterial(sesionCodigo, id, datos, transaction) {
    const material = await MaterialSesion.findOne({ where: { sesionCodigo, id }, transaction });
    if (!material) return false;
    if (datos) await material.update(datos, { transaction });
    else await material.destroy({ transaction });
    return true;
  }

  cierresPorTutor(tutorId, filtros) {
    return this.findAll({
      attributes: ['fecha', 'curso', 'estado'],
      where: condiciones({ tutorId }, { ...filtros, estado: ['realizada', 'no-asistio'] }),
      include: [{
        model: CierreSesion, as: 'cierre', required: true,
        where: { finalizado: true }, attributes: ['duracionRealMin', 'estadoFinal'],
      }],
      order: [['fecha', 'ASC']],
    });
  }
}

export default new Hu5Repository(Sesion);
