import sequelize from '../config/database.js';
import Usuario from './Usuario.js';
import PerfilTutor from './PerfilTutor.js';
import CursoTutor from './CursoTutor.js';
import BloqueDisponibilidad from './BloqueDisponibilidad.js';

/**
 * Archivo centralizador de modelos y asociaciones de Sequelize.
 * Aquí cada historia funcional (HU-1 a HU-6) registra sus modelos
 * y define sus relaciones (hasMany, belongsTo, hasOne) antes de sincronizar.
 */

// Usuario <-> PerfilTutor (1:1)
Usuario.hasOne(PerfilTutor, {
  foreignKey: 'tutorId',
  sourceKey: 'id',
  as: 'perfilTutor',
  onDelete: 'CASCADE',
});
PerfilTutor.belongsTo(Usuario, {
  foreignKey: 'tutorId',
  targetKey: 'id',
  as: 'usuario',
});

// Usuario <-> CursoTutor (1:N con FK física hacia usuarios.id)
Usuario.hasMany(CursoTutor, {
  foreignKey: 'tutorId',
  sourceKey: 'id',
  as: 'cursos',
  onDelete: 'CASCADE',
});
CursoTutor.belongsTo(Usuario, {
  foreignKey: 'tutorId',
  targetKey: 'id',
  as: 'tutor',
});

// PerfilTutor <-> CursoTutor (1:N lógico por tutorId para anidar perfilTutor.cursos)
PerfilTutor.hasMany(CursoTutor, {
  foreignKey: 'tutorId',
  sourceKey: 'tutorId',
  as: 'cursos',
  constraints: false,
});
CursoTutor.belongsTo(PerfilTutor, {
  foreignKey: 'tutorId',
  targetKey: 'tutorId',
  as: 'perfilTutor',
  constraints: false,
});

// Usuario <-> BloqueDisponibilidad (1:N)
Usuario.hasMany(BloqueDisponibilidad, {
  foreignKey: 'tutorId',
  sourceKey: 'id',
  as: 'disponibilidad',
  onDelete: 'CASCADE',
});
BloqueDisponibilidad.belongsTo(Usuario, {
  foreignKey: 'tutorId',
  targetKey: 'id',
  as: 'tutor',
});

export {
  sequelize,
  Usuario,
  PerfilTutor,
  CursoTutor,
  BloqueDisponibilidad,
};

export default {
  sequelize,
  Usuario,
  PerfilTutor,
  CursoTutor,
  BloqueDisponibilidad,
};
