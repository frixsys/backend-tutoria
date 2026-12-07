import { Op } from 'sequelize';
import { CierreSesion, MaterialSesion, Sesion, TrazabilidadSesion } from '../models/relaciones.js';
import RepositoryBase from './RepositoryBase.js';
import { INCLUDE_PERSONAS } from './sesiones.repository.js';

const incluirDetalle = [
  ...INCLUDE_PERSONAS,
  { model: CierreSesion, as: 'cierre' },
  {
    model: TrazabilidadSesion, as: 'trazabilidad',
    attributes: ['fecha', 'evento', 'actor', 'detalle'],
  },
  {
    model: MaterialSesion, as: 'materiales', separate: true,
    attributes: ['id', 'titulo', 'url', 'descripcion', 'sesionCodigo'],
    order: [['createdAt', 'ASC'], ['id', 'ASC']],
  },
];
const ordenarEventos = [
  [{ model: TrazabilidadSesion, as: 'trazabilidad' }, 'fecha', 'ASC'],
  [{ model: TrazabilidadSesion, as: 'trazabilidad' }, 'id', 'ASC'],
];

function condiciones(participante, { curso, desde, hasta, estado }) {
  return {
    ...participante,
    fecha: {
      [Op.ne]: null,
      ...(desde && { [Op.gte]: desde }),
      ...(hasta && { [Op.lte]: hasta }),
    },
    ...(curso && { cursoCodigo: curso }),
    ...(estado && { estado }),
  };
}

class CierresRepository extends RepositoryBase {
  listar(participante, filtros) {
    return this.findAll({
      where: condiciones(participante, filtros),
      include: incluirDetalle,
      order: [['fecha', 'DESC'], ['horaInicio', 'DESC'], ['codigo', 'ASC'], ...ordenarEventos],
    });
  }

  detalle(codigo, participante, transaction) {
    return this.findOneWhere(
      { codigo, ...participante },
      { include: incluirDetalle, order: ordenarEventos, transaction },
    );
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

  async registrarDesenlace(sesion, estado, evento, transaction) {
    await sesion.update({ estado }, { transaction });
    await TrazabilidadSesion.create({ ...evento, sesionId: sesion.id }, { transaction });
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

export default new CierresRepository(Sesion);
