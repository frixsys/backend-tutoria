import sequelize from '../config/database.js';
import Usuario from './Usuario.js';
import PerfilTutor from './PerfilTutor.js';
import CursoTutor from './CursoTutor.js';
import BloqueDisponibilidad from './BloqueDisponibilidad.js';
import Sesion from './Sesion.js';
import TrazabilidadSesion from './TrazabilidadSesion.js';
import CierreSesion from './CierreSesion.js';
import MaterialSesion from './MaterialSesion.js';
import Valoracion from './Valoracion.js';
import RecuperacionContrasena from './RecuperacionContrasena.js';
import InvitacionCoordinador from './InvitacionCoordinador.js';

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

// Usuario <-> Sesion (HU-4): una persona participa como tutor o como estudiante
Usuario.hasMany(Sesion, {
  foreignKey: 'tutorId',
  sourceKey: 'id',
  as: 'sesionesComoTutor',
});
Usuario.hasMany(Sesion, {
  foreignKey: 'estudianteId',
  sourceKey: 'id',
  as: 'sesionesComoEstudiante',
});
Sesion.belongsTo(Usuario, {
  foreignKey: 'tutorId',
  targetKey: 'id',
  as: 'tutor',
});
Sesion.belongsTo(Usuario, {
  foreignKey: 'estudianteId',
  targetKey: 'id',
  as: 'estudiante',
});

// Sesion <-> TrazabilidadSesion (HU-4): historial de eventos de cada sesión
Sesion.hasMany(TrazabilidadSesion, {
  foreignKey: 'sesionId',
  sourceKey: 'id',
  as: 'trazabilidad',
  onDelete: 'CASCADE',
});
TrazabilidadSesion.belongsTo(Sesion, {
  foreignKey: 'sesionId',
  targetKey: 'id',
  as: 'sesion',
});

Sesion.hasOne(CierreSesion, { foreignKey: 'sesionCodigo', as: 'cierre', onDelete: 'CASCADE' });
CierreSesion.belongsTo(Sesion, { foreignKey: 'sesionCodigo', as: 'sesion' });
Sesion.hasMany(MaterialSesion, { foreignKey: 'sesionCodigo', as: 'materiales', onDelete: 'CASCADE' });
MaterialSesion.belongsTo(Sesion, { foreignKey: 'sesionCodigo', as: 'sesion' });
Sesion.hasOne(Valoracion, { foreignKey: 'sesionCodigo', as: 'valoracion', onDelete: 'RESTRICT' });
Valoracion.belongsTo(Sesion, { foreignKey: 'sesionCodigo', as: 'sesion' });
Valoracion.belongsTo(Usuario, { foreignKey: 'autorId', as: 'autor', onDelete: 'RESTRICT' });
// HU-1: Recuperacion de contrasena.
Usuario.hasMany(RecuperacionContrasena, {
  foreignKey: 'usuarioId',
  as: 'recuperaciones',
  onDelete: 'CASCADE'
});

RecuperacionContrasena.belongsTo(Usuario, {
  foreignKey: 'usuarioId',
  as: 'usuario'
});

export {
  sequelize,
  Usuario,
  PerfilTutor,
  CursoTutor,
  BloqueDisponibilidad,
  Sesion,
  CierreSesion,
  MaterialSesion,
  Valoracion,
  TrazabilidadSesion,
};

export default {
  sequelize,
  Usuario,
  PerfilTutor,
  CursoTutor,
  BloqueDisponibilidad,
  Sesion,
  CierreSesion,
  MaterialSesion,
  Valoracion,
  TrazabilidadSesion,
};
