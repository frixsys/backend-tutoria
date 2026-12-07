import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import app from '../../app.js';
import migrarEsquema from '../data/migrate-esquema.js';
import {
  BloqueDisponibilidad,
  CursoTutor,
  PerfilTutor,
  Usuario,
  sequelize,
} from '../models/relaciones.js';

const prefijo = randomUUID().slice(0, 8);
const carreraPrueba = `CarreraHU3-${prefijo}`;
const cursoA = `H3A${prefijo.slice(0, 4).toUpperCase()}`;
const cursoB = `H3B${prefijo.slice(0, 4).toUpperCase()}`;

const ids = {
  tutor1: `${prefijo}-tutor-1`,
  tutor2: `${prefijo}-tutor-2`,
  tutor3: `${prefijo}-tutor-3`,
  tutorSinHorarios: `${prefijo}-tutor-sin-horarios`,
  tutorInactivo: `${prefijo}-tutor-inactivo`,
  tutorSuspendido: `${prefijo}-tutor-suspendido`,
  soloEstudiante: `${prefijo}-solo-estudiante`,
};

let servidor;
let base;
let preparado = false;

async function pedir(ruta) {
  const respuesta = await fetch(`${base}${ruta}`);
  return {
    status: respuesta.status,
    body: await respuesta.json(),
  };
}

function obtenerLunesSemanaOffset(offset = 0) {
  const ahoraLima = new Date(Date.now() - 5 * 60 * 60 * 1000);
  const indiceHoy = (ahoraLima.getUTCDay() + 6) % 7;
  return new Date(
    Date.UTC(
      ahoraLima.getUTCFullYear(),
      ahoraLima.getUTCMonth(),
      ahoraLima.getUTCDate() - indiceHoy + offset * 7
    )
  );
}

function fechaISO(fechaUTC) {
  const anio = fechaUTC.getUTCFullYear();
  const mes = String(fechaUTC.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(fechaUTC.getUTCDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

before(async () => {
  await migrarEsquema();
  preparado = true;

  await Usuario.bulkCreate([
    {
      id: ids.tutor1,
      nombres: 'Álvaro',
      apellidos: 'Zúñiga HU3',
      correo: `${ids.tutor1}@aloe.ulima.edu.pe`,
      passwordHash: '$2b$10$secretoDePruebaNoDebeExponerse',
      celular: '999111222',
      rol: ['estudiante', 'tutor'],
      carrera: carreraPrueba,
      ciclo: 8,
      fotoUrl: '/img/test-1.jpg',
      estado: 'activo',
    },
    {
      id: ids.tutor2,
      nombres: 'Beatriz',
      apellidos: 'Acuña HU3',
      correo: `${ids.tutor2}@aloe.ulima.edu.pe`,
      passwordHash: '$2b$10$secretoDePruebaNoDebeExponerse',
      celular: '999111333',
      rol: ['estudiante', 'tutor'],
      carrera: carreraPrueba,
      ciclo: 9,
      fotoUrl: '/img/test-2.jpg',
      estado: 'activo',
    },
    {
      id: ids.tutor3,
      nombres: 'Camila',
      apellidos: 'Méndez HU3',
      correo: `${ids.tutor3}@aloe.ulima.edu.pe`,
      passwordHash: '$2b$10$secretoDePruebaNoDebeExponerse',
      celular: '999111444',
      rol: ['tutor'],
      carrera: carreraPrueba,
      ciclo: 7,
      estado: 'activo',
    },
    {
      id: ids.tutorSinHorarios,
      nombres: 'Diego',
      apellidos: 'Núñez HU3',
      correo: `${ids.tutorSinHorarios}@aloe.ulima.edu.pe`,
      rol: ['tutor'],
      carrera: carreraPrueba,
      ciclo: 6,
      estado: 'activo',
    },
    {
      id: ids.tutorInactivo,
      nombres: 'Elena',
      apellidos: 'Inactiva HU3',
      correo: `${ids.tutorInactivo}@aloe.ulima.edu.pe`,
      rol: ['tutor'],
      carrera: carreraPrueba,
      ciclo: 8,
      estado: 'activo',
    },
    {
      id: ids.tutorSuspendido,
      nombres: 'Fernando',
      apellidos: 'Suspendido HU3',
      correo: `${ids.tutorSuspendido}@aloe.ulima.edu.pe`,
      rol: ['tutor'],
      carrera: carreraPrueba,
      ciclo: 8,
      estado: 'suspendido',
    },
    {
      id: ids.soloEstudiante,
      nombres: 'Gabriela',
      apellidos: 'Estudiante HU3',
      correo: `${ids.soloEstudiante}@aloe.ulima.edu.pe`,
      rol: ['estudiante'],
      carrera: carreraPrueba,
      ciclo: 5,
      estado: 'activo',
    },
  ]);

  await PerfilTutor.bulkCreate([
    {
      tutorId: ids.tutor1,
      activo: true,
      biografia: 'Especialista en álgebra lineal',
      modalidad: 'ambas',
      sedePreferencia: 'Pabellón O',
      promedio: 4.9,
      totalResenas: 12,
    },
    {
      tutorId: ids.tutor2,
      activo: true,
      biografia: 'Tutoría práctica de física y cálculo',
      modalidad: 'presencial',
      sedePreferencia: 'Biblioteca',
      promedio: 4.3,
      totalResenas: 8,
    },
    {
      tutorId: ids.tutor3,
      activo: true,
      biografia: 'Sesiones remotas',
      modalidad: 'remota',
      promedio: 4.7,
      totalResenas: 5,
    },
    {
      tutorId: ids.tutorSinHorarios,
      activo: true,
      biografia: 'Sin disponibilidad cargada',
      modalidad: 'remota',
      promedio: 4.1,
      totalResenas: 2,
    },
    {
      tutorId: ids.tutorInactivo,
      activo: false,
      modalidad: 'ambas',
      promedio: 5.0,
      totalResenas: 20,
    },
    {
      tutorId: ids.tutorSuspendido,
      activo: true,
      modalidad: 'ambas',
      promedio: 5.0,
      totalResenas: 20,
    },
  ]);

  await CursoTutor.bulkCreate([
    {
      tutorId: ids.tutor1,
      codigo: cursoA,
      nombre: 'Matemática Básica HU3',
      nivel: 'avanzado',
      experiencia: '2 ciclos',
    },
    {
      tutorId: ids.tutor1,
      codigo: cursoB,
      nombre: 'Programación Lógica HU3',
      nivel: 'intermedio',
      experiencia: '1 ciclo',
    },
    {
      tutorId: ids.tutor2,
      codigo: cursoA,
      nombre: 'Matemática Básica HU3',
      nivel: 'intermedio',
    },
    {
      tutorId: ids.tutor3,
      codigo: cursoB,
      nombre: 'Programación Lógica HU3',
      nivel: 'basico',
    },
    {
      tutorId: ids.tutorInactivo,
      codigo: cursoA,
      nombre: 'Matemática Básica HU3',
      nivel: 'avanzado',
    },
    {
      tutorId: ids.tutorSuspendido,
      codigo: cursoA,
      nombre: 'Matemática Básica HU3',
      nivel: 'avanzado',
    },
  ]);

  const lunesSiguiente = obtenerLunesSemanaOffset(1);
  const lunesSiguienteISO = fechaISO(lunesSiguiente);
  const martesSiguienteISO = fechaISO(
    new Date(lunesSiguiente.getTime() + 86_400_000)
  );

  await BloqueDisponibilidad.bulkCreate([
    {
      tutorId: ids.tutor1,
      tipo: 'recurrente',
      dia: 'lunes',
      horaInicio: '09:00',
      horaFin: '11:00',
      estado: 'libre',
    },
    {
      tutorId: ids.tutor1,
      tipo: 'recurrente',
      dia: 'miercoles',
      horaInicio: '14:00',
      horaFin: '15:00',
      estado: 'libre',
    },
    // Excepción que bloquea el lunes de la semana siguiente para tutor1
    {
      tutorId: ids.tutor1,
      tipo: 'excepcion',
      dia: 'lunes',
      horaInicio: '09:00',
      horaFin: '11:00',
      fecha: lunesSiguienteISO,
      estado: 'no-disponible',
    },
    // tutor2 solo tiene un bloque el martes y una excepción ese martes de semana 1
    {
      tutorId: ids.tutor2,
      tipo: 'recurrente',
      dia: 'martes',
      horaInicio: '10:00',
      horaFin: '12:00',
      estado: 'libre',
    },
    {
      tutorId: ids.tutor2,
      tipo: 'excepcion',
      dia: 'martes',
      horaInicio: '08:00',
      horaFin: '20:00',
      fecha: martesSiguienteISO,
      estado: 'no-disponible',
    },
    {
      tutorId: ids.tutor3,
      tipo: 'recurrente',
      dia: 'viernes',
      horaInicio: '16:00',
      horaFin: '18:00',
      estado: 'libre',
    },
  ]);

  servidor = app.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  try {
    if (servidor) {
      await new Promise((resolve, reject) =>
        servidor.close((error) => (error ? reject(error) : resolve()))
      );
    }
    if (preparado) {
      await BloqueDisponibilidad.destroy({
        where: { tutorId: Object.values(ids) },
      });
      await CursoTutor.destroy({ where: { tutorId: Object.values(ids) } });
      await PerfilTutor.destroy({ where: { tutorId: Object.values(ids) } });
      await Usuario.destroy({ where: { id: Object.values(ids) } });
    }
  } finally {
    await sequelize.close();
  }
});

test('GET /api/tutores pagina, excluye inactivos/suspendidos y protege datos privados', async () => {
  const res = await pedir(
    `/api/tutores?carrera=${encodeURIComponent(carreraPrueba)}&limit=2&page=1`
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.paginacion.total, 4);
  assert.equal(res.body.paginacion.page, 1);
  assert.equal(res.body.paginacion.limit, 2);
  assert.equal(res.body.paginacion.totalPaginas, 2);
  assert.equal(res.body.items.length, 2);

  // Orden por defecto es promedio descendente: tutor1 (4.9), tutor3 (4.7)
  assert.deepEqual(
    res.body.items.map((t) => t.id),
    [ids.tutor1, ids.tutor3]
  );

  for (const item of res.body.items) {
    assert.equal(Object.hasOwn(item, 'passwordHash'), false);
    assert.equal(Object.hasOwn(item, 'correo'), false);
    assert.equal(Object.hasOwn(item, 'celular'), false);
    assert.notEqual(item.id, ids.tutorInactivo);
    assert.notEqual(item.id, ids.tutorSuspendido);
    assert.notEqual(item.id, ids.soloEstudiante);
  }

  assert.ok(res.body.opciones.carreras.includes(carreraPrueba));
  assert.ok(res.body.opciones.cursos.some((c) => c.codigo === cursoA));

  const pagina2 = await pedir(
    `/api/tutores?carrera=${encodeURIComponent(carreraPrueba)}&limit=2&page=2`
  );
  assert.equal(pagina2.status, 200);
  assert.deepEqual(
    pagina2.body.items.map((t) => t.id),
    [ids.tutor2, ids.tutorSinHorarios]
  );
});

test('GET /api/tutores aplica búsqueda sin tildes, filtros combinados y estado vacío', async () => {
  // Búsqueda sin tildes por nombre ("alvaro zuniga")
  const porNombre = await pedir(
    `/api/tutores?carrera=${encodeURIComponent(carreraPrueba)}&busqueda=alvaro%20zuniga`
  );
  assert.equal(porNombre.status, 200);
  assert.deepEqual(
    porNombre.body.items.map((t) => t.id),
    [ids.tutor1]
  );

  // Búsqueda sin tildes por nombre de curso ("matematica basica")
  const porNombreCurso = await pedir(
    `/api/tutores?carrera=${encodeURIComponent(carreraPrueba)}&busqueda=matematica%20basica`
  );
  assert.equal(porNombreCurso.status, 200);
  assert.deepEqual(
    porNombreCurso.body.items.map((t) => t.id),
    [ids.tutor1, ids.tutor2]
  );

  // Filtro modalidad=presencial incluye presencial y ambas
  const presencial = await pedir(
    `/api/tutores?carrera=${encodeURIComponent(carreraPrueba)}&modalidad=presencial`
  );
  assert.equal(presencial.status, 200);
  assert.deepEqual(
    presencial.body.items.map((t) => t.id),
    [ids.tutor1, ids.tutor2]
  );

  // Filtro combinado curso + dia
  const combinado = await pedir(
    `/api/tutores?carrera=${encodeURIComponent(carreraPrueba)}&curso=${cursoB}&dia=viernes`
  );
  assert.equal(combinado.status, 200);
  assert.deepEqual(
    combinado.body.items.map((t) => t.id),
    [ids.tutor3]
  );

  // Sin coincidencias devuelve 200 con items vacío
  const vacio = await pedir(
    `/api/tutores?carrera=${encodeURIComponent(carreraPrueba)}&dia=sabado`
  );
  assert.equal(vacio.status, 200);
  assert.deepEqual(vacio.body.items, []);
  assert.equal(vacio.body.paginacion.total, 0);
  assert.equal(vacio.body.paginacion.totalPaginas, 0);
});

test('GET /api/tutores ordena por nombre, cursos y disponibilidad próxima', async () => {
  const porNombre = await pedir(
    `/api/tutores?carrera=${encodeURIComponent(carreraPrueba)}&orden=nombre`
  );
  assert.equal(porNombre.status, 200);
  assert.deepEqual(
    porNombre.body.items.map((t) => t.id),
    [ids.tutor1, ids.tutor2, ids.tutor3, ids.tutorSinHorarios]
  );

  const porCursos = await pedir(
    `/api/tutores?carrera=${encodeURIComponent(carreraPrueba)}&orden=cursos`
  );
  assert.equal(porCursos.status, 200);
  assert.equal(porCursos.body.items[0].id, ids.tutor1);
  assert.equal(porCursos.body.items[0].perfilTutor.cursos.length, 2);

  const porDisponibilidad = await pedir(
    `/api/tutores?carrera=${encodeURIComponent(carreraPrueba)}&orden=disponibilidad`
  );
  assert.equal(porDisponibilidad.status, 200);
  // tutorSinHorarios no tiene bloques libres, por lo que queda al final
  assert.equal(porDisponibilidad.body.items.at(-1).id, ids.tutorSinHorarios);
});

test('GET /api/tutores/:id devuelve ficha pública segura y 404 para inactivos/inexistentes', async () => {
  const res = await pedir(`/api/tutores/${ids.tutor1}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.id, ids.tutor1);
  assert.equal(res.body.perfilTutor.cursos.length, 2);
  assert.equal(res.body.perfilTutor.sedePreferencia, 'Pabellón O');
  assert.equal(Object.hasOwn(res.body, 'passwordHash'), false);
  assert.equal(Object.hasOwn(res.body, 'correo'), false);
  assert.equal(Object.hasOwn(res.body, 'celular'), false);

  for (const idInvalido of [
    ids.tutorInactivo,
    ids.tutorSuspendido,
    ids.soloEstudiante,
    'no-existe-hu3',
  ]) {
    const noDisponible = await pedir(`/api/tutores/${idInvalido}`);
    assert.equal(noDisponible.status, 404);
  }
});

test('GET /api/tutores/:id/disponibilidad cruza recurrentes, excepciones y semana sin bloques libres', async () => {
  // tutor1 en semana 1 tiene lunes bloqueado por excepción, pero miércoles libre
  const sem1Tutor1 = await pedir(
    `/api/tutores/${ids.tutor1}/disponibilidad?semana=1`
  );
  assert.equal(sem1Tutor1.status, 200);
  assert.equal(sem1Tutor1.body.dias.length, 6);
  assert.equal(sem1Tutor1.body.tieneHorariosRegistrados, true);
  assert.equal(sem1Tutor1.body.tieneBloquesLibres, true);

  const lunes9 = sem1Tutor1.body.bloques.find(
    (b) => b.dia === 'lunes' && b.horaInicio === '09:00'
  );
  const miercoles14 = sem1Tutor1.body.bloques.find(
    (b) => b.dia === 'miercoles' && b.horaInicio === '14:00'
  );
  assert.equal(lunes9.estado, 'no-disponible');
  assert.equal(miercoles14.estado, 'libre');

  // tutor2 en semana 1 tiene todo bloqueado por excepción -> tieneBloquesLibres: false
  const sem1Tutor2 = await pedir(
    `/api/tutores/${ids.tutor2}/disponibilidad?semana=1`
  );
  assert.equal(sem1Tutor2.status, 200);
  assert.equal(sem1Tutor2.body.tieneHorariosRegistrados, true);
  assert.equal(sem1Tutor2.body.tieneBloquesLibres, false);

  // Rango explícito desde/hasta
  const rangoTutor1 = await pedir(
    `/api/tutores/${ids.tutor1}/disponibilidad?desde=${sem1Tutor1.body.desde}&hasta=${sem1Tutor1.body.hasta}`
  );
  assert.equal(rangoTutor1.status, 200);
  assert.equal(rangoTutor1.body.desde, sem1Tutor1.body.desde);
  assert.equal(rangoTutor1.body.hasta, sem1Tutor1.body.hasta);

  // tutorSinHorarios -> tieneHorariosRegistrados: false, tieneBloquesLibres: false
  const sinHorarios = await pedir(
    `/api/tutores/${ids.tutorSinHorarios}/disponibilidad?semana=0`
  );
  assert.equal(sinHorarios.status, 200);
  assert.equal(sinHorarios.body.tieneHorariosRegistrados, false);
  assert.equal(sinHorarios.body.tieneBloquesLibres, false);
});

test('Endpoints HU-3 devuelven 400 ante parámetros inválidos', async () => {
  const rutasInvalidas = [
    '/api/tutores?modalidad=hibrida',
    '/api/tutores?dia=domingo',
    '/api/tutores?orden=precio',
    '/api/tutores?page=0',
    '/api/tutores?limit=51',
    '/api/tutores?limit=abc',
    `/api/tutores/${ids.tutor1}/disponibilidad?semana=abc`,
    `/api/tutores/${ids.tutor1}/disponibilidad?desde=2026-12-07`,
    `/api/tutores/${ids.tutor1}/disponibilidad?desde=2026-02-30&hasta=2026-03-02`,
    `/api/tutores/${ids.tutor1}/disponibilidad?semana=0&desde=2026-12-07&hasta=2026-12-12`,
  ];

  for (const ruta of rutasInvalidas) {
    const res = await pedir(ruta);
    assert.equal(res.status, 400, `Se esperaba 400 para ${ruta}`);
    assert.equal(typeof res.body.error, 'string');
  }
});
