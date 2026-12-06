# HU-4 — Agenda de sesiones · Backend

API REST, modelos y reglas de negocio de la agenda de sesiones. Complementa a `frontend/docs/hu-4.md` (interfaz) y sigue la arquitectura de `planificacion.md` §5: **ruta → controlador → servicio → repositorio → modelo**.

## 1. Alcance

| Incluye (HU-4) | No incluye |
|---|---|
| Solicitar una sesión (estudiante) | Inicio de sesión y registro (HU-1): solo se **verifica** el JWT que ese login emita |
| Aceptar, rechazar con motivo y proponer otro horario (tutor) | Cierre de sesión, asistencia y materiales (HU-5) |
| Responder una propuesta; reprogramar; cancelar | Calificaciones (HU-6) |
| Listar y ver mis sesiones, con trazabilidad | Disponibilidad semanal del tutor (HU-2) |
| Bloques ocupados de un tutor (público) | |
| Validación de solapamiento y ventanas de tiempo | |
| Seed de sesiones y pruebas automáticas | |

## 2. Estructura (archivos nuevos)

```
src/
├── models/        Sesion.js · TrazabilidadSesion.js           (+ registro en relaciones.js)
├── repositories/  sesiones.repository.js                       único acceso a Sequelize
├── services/      sesiones.service.js · reglasSesion.js · ErrorNegocio.js
├── controllers/   sesiones.controller.js
├── routes/        sesiones.routes.js                           se monta en /api/sesiones
├── middlewares/   autenticar.js · asyncHandler.js
├── data/          migrate-sesiones.js                          seed (lee sesiones.json del frontend)
└── tests/         reglasSesion.test.js · sesiones.service.test.js · generarToken.js · sesiones.http
```

- **`reglasSesion.js`**: reglas puras (solapamiento, ventanas, validaciones, fechas de Lima). Es la misma lógica que valida el frontend; aquí se repite porque el servidor no debe confiar en el cliente.
- **`sesiones.service.js`**: orquesta las reglas. Recibe el repositorio por parámetro (`crearServicioSesiones(repositorio)`), por eso se prueba sin base de datos.
- **`sesiones.repository.js`**: consultas Sequelize; devuelve objetos planos con la forma del contrato `Sesion` (`planificacion.md` §10.2), con los resúmenes `tutor` y `estudiante` que usa la interfaz.

## 3. Modelo de datos

**`sesiones`** (`Sesion`): `id` (clave técnica, autoincremental) · `codigo` (único, `TU-2026-0184`, el que se usa en las URLs) · `tutorId` y `estudianteId` (FK a `usuarios.id`) · `cursoCodigo`, `cursoNombre` · `tema` · `fecha` (DATEONLY) · `horaInicio`, `horaFin` (`"16:00"`) · `modalidad` (`presencial`|`remota`) · `enlaceSesion` · `estado` · `motivoRechazo` · `horarioAlternativo` (JSONB) · `canceladaPor`. Índices por `(tutorId, fecha)`, `(estudianteId, fecha)` y `estado`.

**`trazabilidad_sesion`** (`TrazabilidadSesion`): `id` · `sesionId` (FK, borrado en cascada) · `fecha` · `evento` · `actor` · `detalle`. HU-5 puede registrar sus eventos (por ejemplo, el cierre) en esta misma tabla.

**Estados:** `pendiente` → `programada` (aceptar) · `rechazada` (rechazar) · `horario-propuesto` (proponer). La propuesta aceptada deja la sesión `programada`; rechazada, vuelve a su estado anterior (si era una sesión) o se cancela (si era una solicitud). Una programada puede pasar a `cancelada`, o a `realizada`/`no-asistio` (lo asigna HU-5).

`horarioAlternativo`: `{ fecha, horaInicio, horaFin, propuestoPor: "tutor"|"estudiante", estadoPrevio, mensaje }`.

Las tablas se crean solas: `sequelize.sync({ alter: false })` crea las que faltan al iniciar y no toca las existentes.

## 4. Endpoints (`/api/sesiones`)

Salvo `/ocupados`, todos exigen `Authorization: Bearer <JWT>`. Las respuestas con una sesión devuelven el objeto completo (con `trazabilidad`, `tutor` y `estudiante`).

| Método y ruta | Quién | Éxito | Errores posibles |
|---|---|---|---|
| `GET /ocupados?tutorId=&desde=&hasta=` | Público | 200 `[{ fecha, horaInicio, horaFin }]` (sin datos personales; sin fechas: hoy +13 días; máx. 62 días) | 422 |
| `GET /?rol=&estado=&desde=&hasta=` | Autenticado | 200 lista de **mis** sesiones (`rol` = `tutor` o `estudiante`) | 401, 422 |
| `POST /` | Estudiante | 201 sesión `pendiente`. Body: `{ tutorId, curso: { codigo }, tema, modalidad, fecha, horaInicio, horaFin }` | 401, 404, 409, 422 |
| `GET /:codigo` | Tutor o estudiante de la sesión | 200 | 401, 403, 404 |
| `POST /:codigo/aceptar` | Tutor | 200 `programada` (+ enlace si es remota) | 403, 404, 409 |
| `POST /:codigo/rechazar` | Tutor | 200 `rechazada`. Body: `{ motivo }` (10–200 caracteres) | 403, 404, 409, 422 |
| `POST /:codigo/proponer-horario` | Tutor (solicitud o sesión) · estudiante (sesión programada) | 200 `horario-propuesto`. Body: `{ fecha, horaInicio, horaFin?, mensaje? }` | 403, 404, 409, 422 |
| `POST /:codigo/propuesta/aceptar` | La **otra** parte | 200 `programada` en el nuevo horario | 403, 404, 409 |
| `POST /:codigo/propuesta/rechazar` | La **otra** parte | 200 | 403, 404, 409 |
| `POST /:codigo/cancelar` | Tutor o estudiante | 200 `cancelada` | 403, 404, 409, 422 |

### Errores
Formato uniforme del `errorHandler` existente:
```json
{ "error": "Ya tienes una sesión programada el lunes 14/09/2026 de 16:00 a 17:00 con Sebastián Rojas Mendoza (MA101). Elige otro bloque o cancela la sesión anterior.",
  "detalles": { "codigo": "SOLAPAMIENTO_ESTUDIANTE", "campos": {} } }
```
`detalles.codigo` es estable (el frontend decide con él) y `detalles.campos` trae los errores por campo en las validaciones (`{ "tema": "Describe el tema…" }`).

| `codigo` | HTTP | Cuándo |
|---|---|---|
| `NO_AUTENTICADO` | 401 | Falta el token o no es válido |
| `SIN_PERMISO` | 403 | No participa en la sesión, o intenta una acción de otro rol |
| `NO_ENCONTRADA` | 404 | La sesión o el tutor no existen |
| `VALIDACION` | 422 | Datos mal formados (con `campos`) |
| `SOLAPAMIENTO_ESTUDIANTE` / `SOLAPAMIENTO_TUTOR` | 409 | El bloque choca con otra sesión |
| `TRANSICION_INVALIDA` | 409 | El estado actual no permite la acción |
| `BLOQUE_VENCIDO` | 409 | Aceptar algo cuyo horario ya pasó |
| `TUTOR_NO_DISPONIBLE` | 409 | Tutor con perfil inactivo o cuenta no activa |
| `FUERA_DE_VENTANA` | 422 | Cancelar o reprogramar con menos de 12 h de anticipación |

## 5. Reglas de negocio

- **Solapamiento:** mismo día y rangos horarios que se cruzan. Para el estudiante cuentan sus sesiones programadas y sus solicitudes pendientes; para el tutor, solo las programadas. Se revisa a cada persona en ambos roles y se repite al aceptar una solicitud o una propuesta.
- **Cancelar:** las solicitudes siempre; una sesión programada, hasta 12 h antes. El tutor no cancela una solicitud pendiente (debe aceptarla, rechazarla o proponer otro horario).
- **Reprogramar:** misma ventana de 12 h; responde la otra parte.
- **Solicitud válida:** el tutor existe, está activo y dicta el curso; la modalidad es la que ofrece; tema de 10 a 200 caracteres; bloque de lunes a sábado, entre 08:00 y 21:00, posterior al momento actual. El nombre del curso sale de la base de datos, no del cliente.
- **Horas:** se interpretan en hora de Lima (UTC-5).
- **Seguridad:** todo lo que modifica una sesión comprueba en el servidor que la persona autenticada sea el tutor o el estudiante de esa sesión.

### Concurrencia y códigos
- Cada escritura corre en una transacción que toma un bloqueo de PostgreSQL (`pg_advisory_xact_lock`) durante su duración, así dos personas que piden el mismo bloque a la vez no pueden ocuparlo las dos. Es un bloqueo global de la agenda: simple y suficiente a esta escala.
- El código `TU-<año>-<n>` sale de la secuencia de la tabla (`nextval`), que es atómica. `migrate-sesiones.js` la adelanta (`setval`) después de cargar el seed.

## 6. Autenticación

`middlewares/autenticar.js` verifica un JWT (HS256) firmado con `JWT_SECRET`, que debe llevar `{ id }` con el id del usuario; luego comprueba que exista y esté `activo`, y deja `req.usuario = { id, nombres, apellidos, rol, estado }`.

- **Depende de HU-1:** el login del backend debe emitir ese token. Si HU-1 entrega su propio middleware, puede reemplazar este archivo mientras mantenga `req.usuario`.
- **Mientras tanto:** `npm run token -- u-101` genera un token de prueba (8 h). Herramienta solo de desarrollo; se niega a correr con `NODE_ENV=production`.

## 7. Datos semilla

`npm run migrate` ejecuta ahora también `migrate-sesiones.js`, que lee `sesiones.json` del frontend (como el resto de seeds) y carga `sesiones` y `trazabilidad_sesion`. Requiere que antes se hayan migrado los usuarios (el orden ya está en `migrate-all.js`).

- Igual que la demo del frontend, **desplaza las fechas hacia hoy**, en semanas completas para que cada sesión conserve su día de la semana. Con `node src/data/migrate-sesiones.js --sin-desplazar` se dejan las fechas originales (setiembre de 2026).
- Es repetible: restablece las sesiones semilla y conserva las creadas desde la API.
- No carga `calificacion` (HU-6) ni los cierres de HU-5.

## 8. Pruebas

- **`npm test`**: 26 pruebas automáticas (`node:test`, sin dependencias nuevas). Cubren las reglas puras y todo el servicio con un repositorio en memoria: solicitud válida e inválida, ambos tipos de solapamiento, aceptar, rechazar, proponer, aceptar y rechazar propuestas, reprogramar, cancelar y su ventana de 12 h, permisos, transiciones inválidas, listados y bloques ocupados.
- **`src/tests/sesiones.http`** (extensión REST Client): 16 peticiones para probar la API real con tokens de prueba.
- **No cubierto por las pruebas automáticas:** las consultas de `sesiones.repository.js` y el middleware de autenticación, porque requieren PostgreSQL y las dependencias instaladas. Se comprueban con `sesiones.http` la primera vez que se corra el backend.

## 9. Despliegue en Vercel (pendiente)

Todavía no existe la base de datos en Vercel, por eso el despliegue quedó **como comentarios** siguiendo el ejemplo del profesor:

| Archivo | Qué quedó comentado |
|---|---|
| `src/config/database.js` | Conexión por `DATABASE_URL` con SSL, `dialectModule: pg` y `pool: { max: 2 }` |
| `index.js` | Bloque `if (process.env.VERCEL)` y `export default app` en lugar de `main()` |
| `app.js` | CORS limitado a `FRONTEND_URL` |
| `.env.example` | `DATABASE_URL` y `FRONTEND_URL` |

Cuando exista la base: crear las tablas y el seed desde tu computadora con `DATABASE_URL="postgres://…" npm run migrate` (Vercel no ejecuta `sync`), descomentar lo anterior y definir `DATABASE_URL`, `JWT_SECRET` y `FRONTEND_URL` en Vercel. Como los tres archivos son compartidos con el resto del equipo, conviene hacerlo una sola vez entre todos.

## 10. Decisiones y limitaciones

- **No se valida contra la disponibilidad semanal** (`BloqueDisponibilidad`, HU-2): la grilla de la ficha del tutor todavía es de ejemplo y no coincide con esa tabla; exigirla haría fallar solicitudes legítimas. Cuando HU-2 y HU-3 estén conectadas, el servicio puede comprobarlo en `solicitar`.
- **`calificacion`** no se guarda aquí; es de HU-6.
- **Estado final de la sesión (HU-5):** el frontend deriva `realizada`/`no-asistio` de los cierres. En el backend, HU-5 debe cambiar `estado` de la sesión al cerrarla, dentro de su propio endpoint.
- **Una persona no puede ver las sesiones ajenas**, por lo que el frontend ya no puede calcular los bloques ocupados del tutor con sus sesiones locales: debe usar `GET /ocupados`. Un choque con el tutor se detecta al enviar (409), no antes.
- El servicio acepta `horaFin` opcional al proponer: si falta, conserva la duración original.
- Express 4 no captura errores async; por eso las rutas usan `asyncHandler`.
