import 'dotenv/config';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { sequelize, Sesion, Usuario } from '../models/relaciones.js';
import agendaRepository from '../repositories/sesiones.repository.js';
import { generarCodigo } from '../services/reglasSesion.js';
import migrarEsquema from './migrate-esquema.js';
import { CONTRASENA_DEMO } from './migrate-usuarios.js';

const tutor = {
  id: 'u-003', nombres: 'Sebastián', apellidos: 'Rojas Mendoza',
  correo: 'sebastian.rojas@aloe.ulima.edu.pe', rol: ['estudiante', 'tutor'],
};
const estudiante = {
  id: 'u-101', nombres: 'Joaquín', apellidos: 'Medina Talledo',
  correo: '20240930@aloe.ulima.edu.pe', rol: ['estudiante'],
};
const participantes = [tutor, estudiante];
const relojLima = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function horario(diferenciaMin, ahora) {
  const fin = ahora + diferenciaMin * 60_000;
  const [fecha, horaFin] = relojLima.format(fin).split(' ');
  const [inicio, hora] = relojLima.format(fin - 60 * 60_000).split(' ');
  return { fecha, horaFin, horaInicio: inicio === fecha ? hora : '00:00' };
}

async function cargar() {
  await migrarEsquema();
  const ahora = Date.now();
  const ejemplos = [
    [9001, -30, 'programada', 'Ejercicios de integrales por partes'],
    [9002, -90, 'programada', 'Repaso para el examen'],
    [9003, 1440, 'programada', 'Ejercicios de práctica'],
    [9004, -60, 'cancelada', 'Revisión de ejercicios'],
    [9005, -4 * 1440, 'programada', 'Consulta de la semana anterior'],
  ];
  const casos = ejemplos.map(([numero, ...datos]) => [generarCodigo(numero, '2026'), ...datos]);
  const passwordHash = await bcrypt.hash(CONTRASENA_DEMO, 10);
  await agendaRepository.transaccion(async transaction => {
    // La agenda genera el código desde esta misma secuencia.
    await sequelize.query(`
      SELECT setval(secuencia, GREATEST(:ultimo, COALESCE(pg_sequence_last_value(secuencia), 1)))
      FROM (SELECT pg_get_serial_sequence('sesiones', 'id')::regclass AS secuencia) AS agenda
    `, { transaction, replacements: { ultimo: Math.max(...ejemplos.map(([numero]) => numero)) } });
    for (const persona of participantes) {
      const [cuenta] = await Usuario.findOrCreate({
        where: { id: persona.id }, defaults: { ...persona, passwordHash }, transaction,
      });
      if (cuenta.correo === persona.correo && !cuenta.passwordHash) {
        await cuenta.update({ passwordHash }, { transaction });
      }
    }
    for (const [codigo, diferenciaMin, estado, tema] of casos) {
      await Sesion.findOrCreate({
        where: { codigo },
        defaults: {
          tutorId: tutor.id, estudianteId: estudiante.id,
          cursoCodigo: 'MA101', cursoNombre: 'Cálculo I',
          modalidad: 'remota', tema, estado, ...horario(diferenciaMin, ahora),
        },
        transaction,
      });
    }
  });
  console.log('Sesiones de ejemplo HU-5 disponibles:', casos.map(([codigo]) => codigo).join(', '));
}

try {
  if (process.env.NODE_ENV === 'production') throw new Error('Este comando es solo para desarrollo.');
  const [accion, id] = process.argv.slice(2);
  if (accion === 'seed') {
    await cargar();
  } else if (accion === 'token') {
    const persona = participantes.find(participante => participante.id === id);
    if (!persona || !process.env.JWT_SECRET) throw new Error('Indica una cuenta de prueba y configura JWT_SECRET.');
    const usuario = await Usuario.findByPk(id);
    if (usuario?.correo !== persona.correo || usuario.estado !== 'activo') {
      throw new Error('Carga primero las cuentas de prueba con npm run seed:cierres.');
    }
    console.log(jwt.sign({}, process.env.JWT_SECRET, { subject: id, expiresIn: '1h' }));
  } else {
    throw new Error('Usa npm run seed:cierres o npm run token:cierres -- u-003.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
