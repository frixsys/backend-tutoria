# 📋 Hoja de Ruta y Arquitectura Backend — Tutorías entre Pares

**Asignatura:** Programación Web (2026-2 — Universidad de Lima)  
**Tema:** 4 — Tutorías entre Pares  
**Estado general:** Entrega 2 en progreso (Base de datos, modelos compartidos, semillas iniciales y HU-6 implementados; HU-1 a HU-5, HU-7 e integración con frontend en curso)  
**Fuentes de referencia:** `Proyecto_PW_2026-2_Tema4_Tutorias_entre_Pares.docx`, [`planificacion.md`](../../PROYECTO/docs/planificacion.md) y [`historia de usuario 6.md`](./historia%20de%20usuario%206.md)

---

## 1. Tipo de Arquitectura y Visión Backend ↔ Frontend

El sistema adopta una **arquitectura Cliente-Servidor desacoplada** sobre el protocolo HTTP/JSON, dividida en dos aplicaciones independientes dentro del mismo workspace:

1. **Frontend (`PROYECTO/`):** Aplicación de página única (**SPA**) en React + Vite que conserva íntegramente las vistas, componentes compartidos y reglas de presentación de la Entrega 1.
2. **Backend (`backend-tutoria/`):** **Monolito modular bajo estilo API REST**, sin estado (*stateless* mediante JWT), organizado estrictamente en **4 capas internas** por módulo funcional.

### 1.1 Regla de Arquitectura en Capas (Requisito obligatorio)

De acuerdo con la especificación del proyecto, el código se separa en capas con responsabilidades únicas para impedir consultas SQL/ORM en controladores o componentes de UI:

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (PROYECTO/ — React SPA)                    │
│  Vistas / Páginas  →  Context & Hooks  →  Cliente HTTP (src/services/)     │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ HTTPS / JSON + Authorization: Bearer <JWT>
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                    BACKEND (backend-tutoria/ — Express REST)               │
│                                                                            │
│  1. Rutas y Middlewares (src/routes/, src/middlewares/)                    │
│     • Enrutamiento REST (/api/auth, /api/tutores, /api/sesiones, etc.)     │
│     • CORS, parseo JSON, verificación JWT (HS256) y control por rol        │
│                                    │                                       │
│                                    ▼                                       │
│  2. Controladores Delgados (src/controllers/)                              │
│     • Extraen req.params, req.query, req.body y req.usuario                │
│     • Delegan al servicio; responden códigos HTTP; cero consultas a BD     │
│                                    │                                       │
│                                    ▼                                       │
│  3. Servicios de Dominio (src/services/)                                   │
│     • Repiten todas las validaciones en servidor (no confiar en cliente)   │
│     • Aplican reglas de negocio, ventanas horarias y transacciones ACID    │
│                                    │                                       │
│                                    ▼                                       │
│  4. Repositorios y Modelos (src/repositories/, src/models/)                │
│     • Heredan de RepositoryBase (CRUD) + consultas específicas ORM         │
│     • Modelos Sequelize y asociaciones centralizadas en relaciones.js      │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ Driver pg / Sequelize
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                      BASE DE DATOS (PostgreSQL)                            │
│  Tablas relacionales + tipos nativos ARRAY y JSONB + restricciones UNIQUE  │
└────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Principio de Independencia entre Historias (Anti-Bloqueo)

Cada integrante es responsable de principio a fin de su historia funcional (rutas, controlador, servicio, repositorio, pruebas e integración con sus vistas en React), respetando los límites de dominio:

- **Propiedad de entidades:** Quien lidera una HU escribe únicamente sobre sus tablas y expone consultas limpias cuando otra HU necesita leer sus datos.
- **Contrato compartido congelado:** Los nombres de atributos de los modelos Sequelize (`Usuario`, `PerfilTutor`, `CursoTutor`, `BloqueDisponibilidad`, `Sesion`, `CierreSesion`, `Valoracion`) conservan exactamente la nomenclatura definida en `planificacion.md §10.2` para que el frontend reciba respuestas compatibles con la Entrega 1.

---

## 2. Motores, Lenguaje y Stack Tecnológico

| Capa / Rol | Motor o Tecnología | Versión / Detalle en `package.json` | Justificación técnica y restricciones |
| --- | --- | --- | --- |
| **Lenguaje de programación** | JavaScript (ES2022+, ES Modules) | `"type": "module"` en back y front | Unifica el lenguaje en todo el stack (`import`/`export` nativo). |
| **Motor de ejecución (Runtime)** | **Node.js** | `node --watch` (dev), `node --test` (tests) | Ejecución asíncrona orientada a eventos; incluye runner de pruebas nativo sin dependencias pesadas. |
| **Framework web REST** | **Express** | `^4.21.2` | Ligero, explícito y compatible con arquitectura por capas. *(Prohibido NestJS y Firebase según especificación)*. |
| **Motor de Base de Datos** | **PostgreSQL** | Relacional (ACID) | Garantiza integridad referencial, transacciones con bloqueos de fila (`FOR UPDATE`), `UNIQUE` constraints y soporte nativo de `ARRAY` y `JSONB`. |
| **ORM y driver de BD** | **Sequelize** + `pg` + `pg-hstore` | `sequelize ^6.37.5`, `pg ^8.13.3` | Mapeo objeto-relacional, soporte de transacciones, asociaciones en `relaciones.js` y abstracción vía `RepositoryBase`. |
| **Autenticación** | **JSON Web Token (`jsonwebtoken`)** | `^9.0.2` (algoritmo `HS256`) | Sesión *stateless* con claims `sub` (ID de usuario), `rol` y `exp`, ideal para despliegue gratuito sin almacenamiento de sesiones en servidor. |
| **Cifrado de credenciales** | **bcrypt** | `^6.0.0` (cost factor `10`) | Hashing unidireccional con sal aleatoria para contraseñas en PostgreSQL (nunca texto plano). |
| **Configuración y red** | **dotenv** + **cors** | `dotenv ^16.4.7`, `cors ^2.8.5` | Gestión de secretos fuera del repositorio (`.env`) y habilitación controlada de peticiones desde la SPA React. |
| **Frontend (contraparte)** | **React** + **React Router** + **Vite** | `react ^19.2.8`, `react-router-dom ^7.18.4`, `vite ^8.3.0` | SPA con hooks, Context API y CSS propio con tokens de diseño. |

---

## 3. Estado Actual de `backend-tutoria/`

Antes de iniciar los módulos pendientes, la base técnica ya cuenta con las siguientes piezas operativas:

### 3.1 Infraestructura y Transversales Implementados
- [`index.js`](../index.js): Arranque del servidor HTTP (puerto `3001` por defecto), autenticación con PostgreSQL y `sequelize.sync({ alter: false })`.
- [`app.js`](../app.js): Instancia Express con `cors()`, `express.json()`, endpoints de salud (`GET /` y `GET /api/health`), montaje de `/api/valoraciones`, espacios reservados para rutas futuras y `errorHandler` al final.
- [`src/config/database.js`](../src/config/database.js): Instancia `Sequelize` conectada mediante `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`.
- [`src/middlewares/errorHandler.js`](../src/middlewares/errorHandler.js) y [`src/utils/errorHttp.js`](../src/utils/errorHttp.js): Manejador global de excepciones HTTP con formato `{ error, detalles }`.
- [`src/middlewares/estudianteAutenticado.js`](../src/middlewares/estudianteAutenticado.js): Verificación de token `Bearer` (HS256), vigencia `exp` y validación de existencia, estado `activo` y rol `estudiante` en PostgreSQL.
- [`src/repositories/RepositoryBase.js`](../src/repositories/RepositoryBase.js): Clase base genérica con `findAll`, `findOne`, `findOneWhere`, `create` (con soporte de transacción), `update` y `delete`.

### 3.2 Modelos y Esquema PostgreSQL Existente (`src/models/`)

| Modelo | Tabla PostgreSQL | Clave Primaria | Estado actual |
| --- | --- | --- | --- |
| [`Usuario.js`](../src/models/Usuario.js) | `usuarios` | `id` (`STRING(50)`) | Completo (`nombres`, `apellidos`, `correo`, `passwordHash`, `rol[]`, `carrera`, `ciclo`, `fotoUrl`, `celular`, `estado`). |
| [`PerfilTutor.js`](../src/models/PerfilTutor.js) | `perfiles_tutor` | `id` + `tutorId` (`UNIQUE` FK) | Completo (`activo`, `biografia`, `modalidad`, `sedePreferencia`, `promedio`, `totalResenas`, `publicadoDesde`, `fotoUrl`). |
| [`CursoTutor.js`](../src/models/CursoTutor.js) | `cursos_tutor` | `id` (`UNIQUE(tutorId, codigo)`) | Completo (`codigo`, `nombre`, `nivel`, `experiencia`). |
| [`BloqueDisponibilidad.js`](../src/models/BloqueDisponibilidad.js) | `bloques_disponibilidad` | `id` | Completo (`tipo`, `dia`, `horaInicio`, `horaFin`, `fecha`, `estado`). |
| [`Sesion.js`](../src/models/Sesion.js) | `sesiones` | `codigo` (`STRING(50)`) | **Esquema mínimo (para HU-6)**: solo tiene `codigo`, `tutorId`, `estudianteId`, `curso` (`JSONB`), `estado`. **Debe ampliarse en HU-4.** |
| [`CierreSesion.js`](../src/models/CierreSesion.js) | `cierres_sesion` | `sesionCodigo` (`STRING(50)`) | **Esquema mínimo (para HU-6)**: solo tiene asistencias, `finalizado`, `estadoFinal`, `cerradoEn`. **Debe ampliarse en HU-5.** |
| [`Valoracion.js`](../src/models/Valoracion.js) | `valoraciones` | `id` (`sesionCodigo` `UNIQUE`) | Completo (`puntaje`, `aspectos` `JSONB`, `comentario`, `editableHasta`). |

### 3.3 Migraciones Semilla y Módulos Funcionales
- [`src/data/migrate-all.js`](../src/data/migrate-all.js): Migra de forma idempotente `tutores.json` y `estudiantes.json` hacia `usuarios`, `perfiles_tutor`, `cursos_tutor` y `bloques_disponibilidad` (con contraseña de prueba `Tutorias2026!` hasheada con `bcrypt`).
- **HU-6 (Valoraciones):** Implementada íntegramente en backend (`valoraciones.routes.js`, `valoraciones.controller.js`, `valoraciones.service.js`, `valoraciones.repository.js`) con 6 pruebas de integración automatizadas en [`src/tests/valoraciones.test.js`](../src/tests/valoraciones.test.js).

---

## 4. Hoja de Ruta de Implementación Backend

La construcción pendiente se organiza en fases incrementales para no bloquear el avance paralelo del equipo:

### Fase 0 — Núcleo Transversal y Seguridad Compartida *(Prioridad inmediata)*
- [ ] **Middleware general de autenticación y roles:** Extraer de `estudianteAutenticado.js` un middleware base `autenticar.js` (verifica JWT HS256, consulta `Usuario` activo y adjunta `req.usuario = { id, rol, estado }`) y un middleware parametrizable `requiereRol(...roles)` que responda `403` si el usuario no posee el rol requerido. Mantener compatibilidad con `req.estudianteId` para no romper HU-6.
- [ ] **Errores detallados por campo:** Ampliar `errorHttp(statusCode, mensaje, detalles = null)` para retornar validaciones de formulario campo por campo (`{ error: "Datos inválidos", detalles: { correo: "Debe pertenecer a @aloe.ulima.edu.pe" } }`), permitiendo que el frontend muestre errores en línea.
- [ ] **Configuración CORS y límites:** Configurar `cors({ origin: process.env.CORS_ORIGIN?.split(',') || true })` y `express.json({ limit: '1mb' })`.
- [ ] **Completar semillas:** Crear `migrate-sesiones.js`, `migrate-cierres.js`, `migrate-valoraciones.js` (desde `sesiones.json`, `hu5-semilla.json` y `ValoracionMock.json`) e incluir un usuario coordinador semilla para pruebas de HU-1 / HU-7.

### Fase 1 — HU-1: Cuenta y Acceso (`/api/auth` y `/api/usuarios`)
- [ ] **Endpoints:**
  - `POST /api/auth/registro`: Registro de estudiante validando correo institucional `@aloe.ulima.edu.pe`, unicidad, contraseña segura (mínimo 8 caracteres, hasheada con `bcrypt`), carrera y ciclo (1–12). Retorna `201` sin `passwordHash`.
  - `POST /api/auth/registro-coordinador`: Registro por código o token de invitación válido en servidor (`INVITE_COORDINADOR_CODE` o tabla de invitaciones).
  - `POST /api/auth/login`: Verifica credenciales con `bcrypt.compare`, bloquea cuentas `bloqueado`/`suspendido` (`403`), y firma JWT HS256 (`sub`, `rol`, `exp`).
  - `GET /api/auth/me`: Retorna el perfil actual del usuario autenticado (y su estado de perfil tutor si existe).
  - `POST /api/auth/recuperar-password` y `POST /api/auth/restablecer-password`: Flujo en servidor con token temporal (simulado en respuesta/log en modo desarrollo, sin envío real de correos según el alcance).
  - `PATCH /api/usuarios/me` y `PATCH /api/usuarios/me/password`: Edición de fotografía (`fotoUrl`), celular, carrera/ciclo y cambio de contraseña validando la actual.

### Fase 2 — HU-2: Ficha y Disponibilidad del Tutor (`/api/tutores/mi-perfil`, `/cursos`, `/disponibilidad`)
- [ ] **Endpoints privados (`requiereRol('estudiante')` o `requiereRol('tutor')`):**
  - `POST /api/tutores/activar` y `PATCH /api/tutores/mi-perfil`: Activa el rol `tutor` en `Usuario.rol` y crea/actualiza `PerfilTutor` (`activo`, `biografia`, `modalidad`, `sedePreferencia`).
  - `POST /api/tutores/cursos`, `PATCH /api/tutores/cursos/:codigo`, `DELETE /api/tutores/cursos/:codigo`: CRUD de `CursoTutor` con validación de nivel (`basico` | `intermedio` | `avanzado`) y experiencia.
  - `GET /api/tutores/disponibilidad`, `PUT /api/tutores/disponibilidad/recurrente`: Reemplazo/actualización transaccional de bloques recurrentes semanales validando rangos válidos (`horaInicio < horaFin`, sin solapamiento interno).
  - `POST /api/tutores/disponibilidad/excepciones` y `DELETE /api/tutores/disponibilidad/excepciones/:id`: Registro y eliminación de excepciones puntuales por `fecha`, detectando si existen sesiones `programada` afectadas para advertir o gestionar según regla de negocio.

### Fase 3 — HU-3: Directorio de Tutores (`/api/tutores` públicos)
> Ver planificación técnica detallada en [`hu-3-backend.md`](./hu-3-backend.md).
- [ ] **Endpoints públicos (`visitante` y `estudiante`):**
  - `GET /api/tutores`: Listado paginado (`page`, `limit=8`) con filtros combinados (`busqueda`, `carrera`, `curso`, `modalidad`, `dia`), ordenamiento (`promedio`, `cursos`, `disponibilidad`, `nombre`) y metadatos de facetas/paginación (`total`, `totalPaginas`, `opciones`). Excluye cuentas suspendidas/bloqueadas o con `PerfilTutor.activo = false`.
  - `GET /api/tutores/:id`: Ficha pública completa con sus cursos y estado activo.
  - `GET /api/tutores/:id/disponibilidad?semana=0` (o `?desde=YYYY-MM-DD&hasta=YYYY-MM-DD`): Calcula la grilla semanal combinando bloques recurrentes, excepciones puntuales y sesiones activas (`pendiente`, `horario-propuesto`, `programada`) en zona horaria `America/Lima`.

### Fase 4 — HU-4: Agenda de Sesiones (`/api/sesiones`)
- [ ] **Ampliar modelo [`Sesion.js`](../src/models/Sesion.js):** Añadir columnas `tema`, `fecha`, `horaInicio`, `horaFin`, `modalidad`, `enlaceSesion`, `motivoRechazo`, `horarioAlternativo` (`JSONB`), `canceladaPor`, `trazabilidad` (`JSONB`).
- [ ] **Endpoints autenticados:**
  - `POST /api/sesiones`: Solicitud de sesión sobre un bloque libre. En transacción con `LOCK.UPDATE` verifica: curso válido del tutor, modalidad permitida, bloque futuro y **cero solapamiento** tanto en las sesiones (`programada`) del tutor como en las sesiones (`programada` / `pendiente`) del estudiante. Genera código único `TU-2026-XXXX`.
  - `GET /api/sesiones/mias?vista=proximas|historial&estado=...&desde=...&hasta=...`: Agenda del estudiante o del tutor (según rol/query).
  - `GET /api/sesiones/solicitudes`: Solicitudes recibidas por el tutor con contadores (`pendientes`, `aceptadas`, `rechazadas`).
  - `GET /api/sesiones/:codigo`: Detalle y trazabilidad, restringido únicamente a participantes (`tutorId` o `estudianteId`) o coordinador.
  - `PATCH /api/sesiones/:codigo/aceptar`, `PATCH /api/sesiones/:codigo/rechazar`, `PATCH /api/sesiones/:codigo/proponer-horario`, `PATCH /api/sesiones/:codigo/responder-propuesta`, `PATCH /api/sesiones/:codigo/cancelar`: Máquinas de estado estrictas, revalidación de solapamiento al aceptar, ventana de 12 horas para cancelar/reprogramar y registro de evento en `trazabilidad`.

### Fase 5 — HU-5: Desarrollo y Cierre (`/api/sesiones/:codigo/cierre`, `/material`, `/resumen`)
- [ ] **Ampliar modelo [`CierreSesion.js`](../src/models/CierreSesion.js):** Añadir `duracionRealMin` (`INTEGER`), `notas` (`TEXT`), `temasPendientes` (`TEXT`), `material` (`JSONB` array de `{ id, titulo, url, descripcion }`).
- [ ] **Endpoints:**
  - `PUT /api/sesiones/:codigo/cierre` (borrador y cierre definitivo): Verifica rol `tutor` titular de la sesión, estado `programada` y ventana válida (**desde el fin de la sesión hasta 72 h después** en `America/Lima`). Al finalizar actualiza en una sola transacción `CierreSesion` y `Sesion.estado` (`realizada` si ambos asistieron o `no-asistio` si faltó alguno). Exige duración entera de 15 a 240 min (múltiplos de 15) cuando ambos asisten.
  - `POST /api/sesiones/:codigo/material`, `PATCH /api/sesiones/:codigo/material/:materialId`, `DELETE /api/sesiones/:codigo/material/:materialId`: Solo enlaces HTTP/HTTPS válidos (`titulo` ≤ 120, `url` ≤ 2048, sin esquemas `javascript:`).
  - `GET /api/sesiones/historial`: Historial filtrable por curso, estado y periodo.
  - `GET /api/sesiones/resumen-horas`: Agregación SQL (`SUM(duracionRealMin)`) únicamente sobre sesiones con estado `realizada` y cierre finalizado, agrupado por curso y por mes.

### Fase 6 — HU-6: Valoraciones (`/api/valoraciones`)
- [x] **Implementado en backend:** Ver detalle completo en [`historia de usuario 6.md`](./historia%20de%20usuario%206.md).
- [ ] **Integración pendiente:** Conectar los formularios de `CalificarSesion.jsx`, `MisCalificaciones.jsx`, `FichaTutorReseñas.jsx` y el ranking de `Directorio.jsx` contra `/api/valoraciones`, y definir la sincronización de caché de `PerfilTutor.promedio` / `totalResenas` cuando se crea, edita o elimina una valoración.

### Fase 7 — HU-7: Supervisión y Métricas (`/api/admin` — si el equipo cubre HU-7)
- [ ] **Endpoints exclusivos (`requiereRol('coordinador')`):**
  - `GET /api/admin/tutores` y `GET /api/admin/tutores/:id`: Listado con filtros por curso/estado e historial de sesiones.
  - `PATCH /api/admin/tutores/:id/estado`: Suspensión o reactivación con motivo obligatorio registrado (afecta `Usuario.estado` / `PerfilTutor.activo` e impide aparición en el directorio HU-3).
  - `GET /api/admin/usuarios` y `PATCH /api/admin/usuarios/:id/bloqueo`: Gestión paginada de cuentas y bloqueo/desbloqueo.
  - `GET /api/admin/metricas?desde=...&hasta=...`: Consultas agregadas en PostgreSQL para total de sesiones del periodo, tasa de inasistencia, horas acumuladas y distribución por curso y carrera.

---

## 5. Estrategia de Integración Frontend (`PROYECTO/`) ↔ Backend (`backend-tutoria/`)

Actualmente `PROYECTO/src/` no contiene una capa de servicios HTTP (`src/services/`) y persiste el estado en memoria o `localStorage` (`tutorias.identidad.v1`, `tutorias.cuentas.v1`, `tutorias.sesiones.v2`). Para conectar ambos proyectos sin romper la Entrega 1:

1. **Crear `PROYECTO/src/services/api.js`:**
   - Leer la URL base desde `import.meta.env.VITE_API_URL` (ej. `http://localhost:3001/api`).
   - Inyectar automáticamente `Authorization: Bearer <jwt>` si hay sesión activa.
   - Estandarizar el parseo de respuestas y errores (`{ error, detalles }`), mapeando `detalles` a los errores en línea de los formularios y disparando limpieza de sesión ante `401`.
2. **Crear adaptadores de dominio en `PROYECTO/src/services/`:**
   - `authService.js`, `tutoresService.js`, `sesionesService.js`, `valoracionesService.js`.
3. **Migrar los Providers y Hooks de forma transparente:**
   - `AutenticacionProvider` reemplaza PBKDF2 local y `tutorias.cuentas.v1` por `/api/auth/*`, almacenando el JWT (en `sessionStorage` o `localStorage` según «Recordarme»).
   - `useTutores` / `TutoresContext` reemplazan la lectura estática de `tutores.json` por llamadas a `/api/tutores` (manteniendo estados `cargando`, esqueletos y manejo de error).
   - `SesionesProvider` consume `/api/sesiones/*` y `/api/valoraciones/*`, eliminando la dependencia de relojes ancla ficticios en producción.

---

## 6. Detalles Técnicos Críticos que Conviene Considerar

Además de la funcionalidad descrita en las historias, estos aspectos técnicos garantizan estabilidad, seguridad y nota completa en la Entrega 2:

1. **Consistencia de Zona Horaria (`America/Lima`, UTC−05:00):**
   - Los servidores gratuitos en la nube ejecutan Node.js y PostgreSQL en `UTC`. Todas las comparaciones de día actual, bloques horarios (`08:00`–`20:00`), ventana de cancelación (12 h), ventana de cierre (72 h) y plazo de reseña (7 días) deben calcularse explícitamente respecto a `America/Lima` o guardarse en columnas `TIMESTAMP WITH TIME ZONE` (`DataTypes.DATE`) en UTC.
2. **Prevención de Condiciones de Carrera (Concurrencia):**
   - Dos estudiantes podrían intentar reservar el mismo bloque de un tutor al mismo milisegundo (HU-4), o enviar dos valoraciones simultáneas para la misma sesión (HU-6). Se debe mantener el patrón ya usado en `valoraciones.service.js`: `sequelize.transaction` + `LOCK.UPDATE` + restricciones `UNIQUE` en PostgreSQL.
3. **Control de Evolución de Esquema (`sequelize.sync` vs Migraciones):**
   - `index.js` ejecuta `sequelize.sync({ alter: false })`. Cuando se amplíen `Sesion.js` y `CierreSesion.js` (Fases 4 y 5), si la base de datos ya tiene tablas creadas, `sync({ alter: false })` **no agregará las nuevas columnas**. Debe documentarse el uso de scripts de actualización/migración explícitos o recreación limpia de tablas de desarrollo antes de pasar a producción.
4. **Regla de Agregación de Calificaciones (HU-3 ↔ HU-6):**
   - Actualmente `PerfilTutor` almacena `promedio` y `totalResenas` heredados de `tutores.json`, mientras HU-6 calcula estadísticas reales desde `valoraciones`. Se recomienda recalcular o mantener sincronizados `PerfilTutor.promedio` y `PerfilTutor.totalResenas` dentro de la transacción de `POST/PATCH/DELETE /api/valoraciones` (o mediante consulta agregada SQL en HU-3) para evitar discrepancias entre el directorio y la ficha de reseñas.
5. **Seguridad y Preparación para Despliegue en Capa Gratuita:**
   - **Variables de entorno (`.env`):** Añadir a `.env.example` las claves `CORS_ORIGIN`, `JWT_EXPIRES_IN=8h`, `DB_SSL=false` y soporte opcional para `DATABASE_URL` (estándar en Render, Railway, Neon o Supabase).
   - **Conexión SSL en PostgreSQL Cloud:** En `src/config/database.js`, habilitar `dialectOptions: { ssl: { require: true, rejectUnauthorized: false } }` cuando `DB_SSL === 'true'`.
   - **Privacidad de respuestas:** Excluir siempre `passwordHash` mediante `attributes: { exclude: ['passwordHash'] }` o proyecciones explícitas en los repositorios.
6. **Pruebas Automatizadas e Integración Continua:**
   - Replicar el patrón de [`src/tests/valoraciones.test.js`](../src/tests/valoraciones.test.js) (usando `node --test` contra una base PostgreSQL de pruebas con limpieza de registros) para cada nueva historia (`auth.test.js`, `tutores.test.js`, `directorio.test.js`, `sesiones.test.js`) y mantener actualizada la colección [`src/tests/pruebas.http`](../src/tests/pruebas.http).
