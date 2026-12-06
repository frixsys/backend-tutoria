import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { sequelize, Sesion, Usuario } from '../models/relaciones.js';
import migrarEsquemaHu5 from './migrate-esquema-hu5.js';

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
  await sequelize.sync({ alter: false });
  await migrarEsquemaHu5();
  const ahora = Date.now();
  const casos = [
    ['TU-2026-0184', -30, 'programada', 'Ejercicios de integrales por partes'],
    ['TU-HU5-AUSENCIA', -90, 'programada', 'Repaso para el examen'],
    ['TU-HU5-FUTURA', 1440, 'programada', 'Ejercicios de práctica'],
    ['TU-HU5-CANCELADA', -60, 'cancelada', 'Revisión de ejercicios'],
    ['TU-HU5-VENCIDA', -4 * 1440, 'programada', 'Consulta de la semana anterior'],
  ];
  await sequelize.transaction(async transaction => {
    for (const persona of participantes) {
      await Usuario.findOrCreate({ where: { id: persona.id }, defaults: persona, transaction });
    }
    for (const [codigo, diferenciaMin, estado, tema] of casos) {
      await Sesion.findOrCreate({
        where: { codigo },
        defaults: {
          tutorId: tutor.id, estudianteId: estudiante.id,
          curso: { codigo: 'MA101', nombre: 'Cálculo I' },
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
      throw new Error('Carga primero las cuentas de prueba con npm run seed:hu5.');
    }
    console.log(jwt.sign({}, process.env.JWT_SECRET, { subject: id, expiresIn: '1h' }));
  } else {
    throw new Error('Usa npm run seed:hu5 o npm run token:hu5 -- u-003.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
