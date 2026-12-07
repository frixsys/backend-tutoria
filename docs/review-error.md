# Auditoría QA Integral: Backend (`backend-tutoria`) y Frontend (`PROYECTO`)

**Fecha de revisión:** 2026-12-07  
**Alcance:** Revisión de arquitectura, comunicación REST API entre backend y frontend, pruebas HTTP, seguridad de sesiones, manejo de errores y caídas de conexión, integridad de datos/BD, linter, pruebas automatizadas e indentación/formato.  
**Estado:** Solo documentación de errores y anomalías encontradas (no se modificó código fuente de la aplicación). Las tareas específicas de preparación/despliegue en Vercel se mantienen separadas en [deploy-vercel.md](./deploy-vercel.md).

---

## 1. Resumen Ejecutivo y Resultados Observados

Durante la inspección estática, ejecución de suites de prueba, linter, build y pruebas HTTP en vivo contra Express + PostgreSQL (`tutorias_ulima`), se detectaron **errores críticos que rompen la comunicación REST API entre frontend y backend** (respuestas `404` en rutas válidas, fallos de autenticación entre módulos, errores `400` en datos semilla, pérdida de sesión ante errores `5xx`/red y módulos rotos en sistemas case-sensitive).

| Verificación ejecutada | Resultado observado | Detalle principal |
| --- | --- | --- |
| `node --test src/tests/*.test.js` (paralelo en `backend-tutoria`) | **27 pass / 21 fail** (luego **33 pass / 15 fail** tras acceso a BD) | Colisión concurrente de `sequelize.sync()` entre archivos de prueba + 3 fallos reales en `hu5.test.js`. |
| Ejecución secuencial `for f in src/tests/*.test.js` | **5/6 archivos pasan, 1 falla (`hu5.test.js`: 6 pass, 3 fail)** | `hu5.test.js` falla por orden de montaje de rutas en `app.js` (`GET /api/sesiones/hu5` devuelve `404`). |
| `src/tests/autenticacion.test.js` | **0 bytes (archivo vacío)** | Reporta 1 pass sin ninguna aserción; HU-1 y HU-2 carecen de pruebas automatizadas en backend. |
| `npm run lint` en `PROYECTO` | **Falló (144 problemas: 140 errores, 4 warnings)** | `eslint.config.js` no ignora `PROYECTO/frontend/` (contiene un bundle `dist` antiguo), más 2 errores reales en `src/` y 4 warnings de `react-hooks/exhaustive-deps`. |
| `npm run build` en `PROYECTO` | **Exitoso (`dist/` generado en 205 ms)** | Advierte chunk JS > 500 kB (`529.57 kB`). |
| `node --test tests/*.test.mjs` en `PROYECTO` | **51 pass / 0 fail** | Pruebas unitarias locales pasan, pero no prueban integración HTTP real con el backend. |
| Pruebas HTTP en vivo contra `app.js` | **Múltiples fallos funcionales y de contrato** | `GET /api/sesiones/hu5` -> `404`; `POST /api/auth/demo` -> `404`; `PATCH /api/usuarios/me` con `fotoUrl` semilla -> `400`; login `u-001` (`analiz@gmail.com`) -> `400`; rutas inexistentes devuelven HTML. |

---

## 2. Errores Críticos de Comunicación REST API e Integración

### [API-01] Orden invertido de rutas en `/api/sesiones` secuestra los endpoints de HU-5 (`404` en lugar de datos o `403`)
- **Archivo:** `backend-tutoria/app.js` (líneas 40–45)
- **Detalle:** El comentario en línea 44 advierte: `// Las rutas específicas de HU-5 preceden al detalle /:codigo de la agenda.`, sin embargo `app.use('/api/sesiones', sesionesRoutes)` está montado en la **línea 40** y `app.use('/api/sesiones', hu5Routes)` en la **línea 45**.
- **Evidencia HTTP y de tests:**
  - `GET /api/sesiones/hu5?rol=estudiante` con token válido devolvió **`404`**: `{"error":"No encontramos la sesión indicada.","detalles":{"codigo":"NO_ENCONTRADA","campos":{}}}` porque `sesionesRoutes` tiene `router.get('/:codigo', ...)` y capturó `"hu5"` como `:codigo`.
  - Provoca el fallo de 3 pruebas en `backend-tutoria/src/tests/hu5.test.js` (líneas 82, 182 y 260): `404 !== 403` y `TypeError: historial.body.map is not a function`.
  - En el frontend (`PROYECTO/src/hooks/useHu5.js`), rompe `HistorialSesiones`, `DetalleCierreSesion`, `CerrarSesion`, `MaterialCompartido` y la integración con `MisSesiones`.

### [API-02] Incompatibilidad de `VITE_API_URL` entre `services/api.js` y `api/sesionesApi.js` (doble `/api/api/...`)
- **Archivos:**
  - `PROYECTO/src/services/api.js` (líneas 1–3): espera `VITE_API_URL` con `/api` al final (ej. `http://localhost:3001/api`), porque llama a `/auth/login`, `/tutores`, `/sesiones/hu5`, `/valoraciones`.
  - `PROYECTO/src/api/sesionesApi.js` (líneas 5, 64, 102, 109, 115–151): usa `VITE_API_URL ?? 'http://localhost:3001'` y antepone `/api/...` (`/api/sesiones`, `/api/auth/demo`).
- **Impacto:** Cualquier configuración única de `VITE_API_URL` rompe uno de los dos clientes HTTP: si `VITE_API_URL` incluye `/api`, todas las peticiones de HU-4 en `sesionesApi.js` van a `/api/api/sesiones` y `/api/api/auth/demo` (`404`); si no incluye `/api`, fallan HU-1, HU-2, HU-3, HU-5 y HU-6.

### [API-03] `sesionesApi.js` (HU-4) depende de `/api/auth/demo` desactivado (`404`) e ignora el JWT real de HU-1
- **Archivos:**
  - `PROYECTO/src/api/sesionesApi.js` (líneas 55–89)
  - `backend-tutoria/src/routes/authDemo.routes.js` (líneas 19–36)
  - `backend-tutoria/.env` (sin `PERMITIR_TOKEN_DEMO=true`)
- **Detalle:** `sesionesApi.js` solicita un token a `POST /api/auth/demo` enviando solo `{ usuarioId }` en lugar de usar el token JWT almacenado en `localStorage`/`sessionStorage` por `AutenticacionProvider` tras el login real.
- **Evidencia HTTP:** `POST /api/auth/demo` responde `404 {"error":"Ruta no disponible.",...}`.
- **Impacto:** El módulo HU-4 (`MisSesiones`, `Solicitudes`, `DetalleSesion`, `ModalSolicitud`) **no puede autenticarse contra el backend**. Y si se activara `PERMITIR_TOKEN_DEMO=true`, abriría una brecha crítica de suplantación de identidad (obtener JWT válido sin contraseña).

### [API-04] Importación con mayúsculas/minúsculas incorrectas en `authDemo.routes.js` (`ERR_MODULE_NOT_FOUND` en Linux)
- **Archivo:** `backend-tutoria/src/routes/authDemo.routes.js` (línea 4)
- **Detalle:** Importa `import ErrorNegocio from '../services/ErrorNegocio.js';`, pero el archivo real en disco es `backend-tutoria/src/services/errorNegocio.js` (minúscula inicial `e`).
- **Impacto:** En macOS (sistema de archivos insensible a mayúsculas) no falla, pero en cualquier sistema Linux (CI/CD, contenedores o servidores) `app.js` importa `authDemo.routes.js` al arranque y crashea inmediatamente con `ERR_MODULE_NOT_FOUND`. Además, `authDemo.routes.js` debería retirarse porque HU-1 ya está implementada.

### [API-05] Ruta de semillas errónea en `seedHelper.js` (`../../../frontend/src/data` no existe)
- **Archivo:** `backend-tutoria/src/data/seedHelper.js` (líneas 9–11)
- **Detalle:** `path.resolve(__dirname, '../../../frontend/src/data')` apunta a `ProyectoTotal/frontend/src/data`, pero el frontend está en `ProyectoTotal/PROYECTO/src/data`.
- **Impacto:** `npm run migrate` (`migrate-all.js`) y `node src/data/migrate-sesiones.js` fallan con `ENOENT` si no se define manualmente la variable `RUTA_SEMILLA`.

---

## 3. Bugs de Seguridad, Sesiones y Manejo de Conexión / Errores HTTP

### [SEC-01] `AutenticacionProvider` destruye la sesión del usuario ante `502 Bad Gateway`, `503`, `504` o caída de red
- **Archivo:** `PROYECTO/src/context/AutenticacionProvider.jsx` (líneas 48–86)
- **Detalle:** En `recuperarSesion()`, el bloque `catch` (línea 75) ejecuta `limpiarSesion()`, borrando `token` y `rolActivo` de `localStorage`/`sessionStorage` ante **cualquier** excepción de `autenticacionService.obtenerIdentidad()`, sin verificar si `error.status` es `401` o `403`.
- **Impacto:** Ante un `502 Bad Gateway`, `503 Service Unavailable`, `504` o caída momentánea de conexión con la API/BD, el usuario pierde su sesión y es expulsado a `/login`.

### [SEC-02] CORS completamente abierto (`*`) en el backend
- **Archivo:** `backend-tutoria/app.js` (línea 15)
- **Detalle:** `app.use(cors());` acepta peticiones de cualquier origen (`Access-Control-Allow-Origin: *`), verificado mediante `OPTIONS /api/auth/login` con `Origin: https://mi-front.vercel.app`.
- **Impacto:** Permite llamadas desde orígenes no autorizados; debería restringirse por lista blanca configurable mediante variable de entorno (`FRONTEND_URL`).

### [SEC-03] `POST /api/auth/logout` y cambios/restablecimientos de contraseña no invalidan JWTs previos
- **Archivos:**
  - `backend-tutoria/src/controllers/autenticacion.controller.js` (líneas 30–35)
  - `backend-tutoria/src/services/autenticacion.service.js` (líneas 118–128)
- **Detalle:** `cerrarSesion` responde `{ mensaje: 'Sesion cerrada correctamente.' }` sin registrar revocación ni versión de token (`tokenVersion`) en `Usuario`. Un JWT emitido (vigencia `24h`) sigue siendo aceptado tras cerrar sesión o después de cambiar/restablecer la contraseña.

### [SEC-04] Inconsistencia grave entre middlewares de autenticación (`autenticar.js` vs `usuarioAutenticado.js`) y scripts de tokens
- **Archivos:**
  - `backend-tutoria/src/middlewares/autenticar.js` (usado por `sesiones.routes.js`): lee `carga.id ?? carga.sub`, no exige `exp` ni valida tipo/longitud de `id`, asigna `req.usuario`, y no establece `Cache-Control: no-store`.
  - `backend-tutoria/src/middlewares/usuarioAutenticado.js` (usado por `autenticacion.routes.js`, `usuarios.routes.js`, `tutores.routes.js`, `hu5.routes.js`, `estudianteAutenticado.js`): exige estrictamente `typeof identidad?.sub === 'string'` y `Number.isFinite(identidad.exp)`, asigna `req.usuarioAutenticado`, `req.usuarioId`, `req.usuarioRoles`.
  - `backend-tutoria/src/tests/generarToken.js` (línea 28) y `authDemo.routes.js` (línea 34): firman `{ id }` **sin `sub`**.
- **Evidencia HTTP:** Un token firmado con `{ id: 'u-101' }` devuelve **`200`** en `GET /api/sesiones`, pero **`401 El token de acceso es inválido.`** en `/api/usuarios/me`, `/api/tutores/mi-perfil`, `/api/sesiones/hu5*` y `/api/valoraciones/*`.
- **Riesgo adicional:** En `autenticar.js`, un token emitido sin `exp` nunca caduca; y en `estudianteAutenticado.js` (línea 4), a diferencia de `usuarioAutenticado.js`, no establece `res.set('Cache-Control', 'no-store')`.

### [SEC-05] Rutas inexistentes devuelven HTML en vez de JSON 404 y JSON malformado / errores 500 filtran detalles internos
- **Archivo:** `backend-tutoria/app.js` (líneas 48–49) y `backend-tutoria/src/middlewares/errorHandler.js` (líneas 5–13)
- **Evidencia HTTP:**
  - `GET /api/ruta-inexistente` devolvió `404` con `Content-Type: text/html` (`<!DOCTYPE html>...<pre>Cannot GET /api/ruta-inexistente</pre>`).
  - `POST /api/auth/login` con JSON malformado (`{bad json`) devolvió `400` exponiendo el mensaje crudo del parser V8 (`Expected property name or '}' in JSON at position 1 (line 1 column 2)`).
  - Ante una caída de PostgreSQL (`SequelizeConnectionError` / `SequelizeConnectionRefusedError`), `errorHandler.js` devuelve `500` con `err.message` crudo al cliente en lugar de `503 Service Unavailable` con mensaje seguro, y no registra el error con `console.error`.

### [SEC-06] Posibles `500 Internal Server Error` por `req.body = null` en recuperación e invitaciones
- **Archivos:**
  - `backend-tutoria/src/services/recuperacion.service.js` (línea 28 `solicitar(datos = {})` y línea 74 `restablecer(datos = {})`): si `req.body` es `null` JSON, acceder/desestructurar sobre `datos` lanza `TypeError` (`500`).
  - `backend-tutoria/src/services/invitaciones.service.js` (línea 11 `registrar(datos = {})`): desestructurar `datos` cuando es `null` lanza `TypeError` (`500`).

### [SEC-07] Sin limitación de tasa (rate limiting) ni cabeceras de seguridad HTTP (`helmet`)
- **Archivo:** `backend-tutoria/app.js`
- **Detalle:** Los endpoints `/api/auth/login`, `/api/auth/registro`, `/api/auth/recuperar` y `/api/auth/restablecer` no tienen límite de intentos contra fuerza bruta o abuso de solicitudes de recuperación, ni cabeceras de seguridad HTTP estándar.

---

## 4. Bugs Funcionales, de Contrato y de Base de Datos (Backend)

### [BE-01] `app.use('/api/tutores', tutoresRoutes)` está montado duplicado
- **Archivo:** `backend-tutoria/app.js` (líneas 39 y 43)
- **Detalle:** `tutoresRoutes` se registra dos veces consecutivas en `/api/tutores`.

### [BE-02] Semilla de `u-001` tiene correo `@gmail.com` que bloquea su propio login
- **Archivos:**
  - `PROYECTO/src/data/tutores.json` (línea 6): `"correo": "analiz@gmail.com"` para `u-001` (Anita Alvarado Hancco).
  - `backend-tutoria/src/data/migrate-usuarios.js` (línea 50): inserta `analiz@gmail.com` tal cual.
  - `backend-tutoria/src/utils/validacionesUsuario.js` (líneas 8–12) y `PROYECTO/src/utils/autenticacion.js` (líneas 16–22): solo aceptan `@aloe.ulima.edu.pe` o `@ulima.edu.pe`.
- **Evidencia HTTP:** `POST /api/auth/login` con `analiz@gmail.com` devuelve `400 {"error":"Datos invalidos.","detalles":{"correo":"Ingresa un correo institucional válido."}}`. El usuario `u-001` no puede iniciar sesión ni en frontend ni en backend.

### [BE-03] `PATCH /api/usuarios/me` rechaza el `fotoUrl` relativo (`/img/...`) que poseen todos los usuarios semilla
- **Archivos:**
  - `backend-tutoria/src/utils/validacionesUsuario.js` (líneas 126–144)
  - `PROYECTO/src/pages/MiCuenta.jsx` (líneas 115–120, 262, 286)
  - `PROYECTO/src/data/estudiantes.json` y `tutores.json` (`fotoUrl: "/img/u-101.jpg"`, etc.)
- **Evidencia HTTP:** `PATCH /api/usuarios/me` con el propio `fotoUrl: "/img/u-101.jpg"` del usuario autenticado devuelve `400 {"error":"Datos invalidos.","detalles":{"fotoUrl":"Ingresa una URL HTTPS válida."}}`.
- **Impacto:** En `MiCuenta.jsx` (línea 262), el campo usa `<input type="url">`, por lo que cualquier usuario semilla falla la validación HTML5 del navegador y del backend al intentar editar su nombre, celular o ciclo si no borra manualmente su foto.

### [BE-04] `PerfilTutor.promedio` y `PerfilTutor.totalResenas` quedan desincronizados al crear/editar/eliminar valoraciones
- **Archivos:**
  - `backend-tutoria/src/services/valoraciones.service.js` (métodos `crear`, `actualizar`, `eliminar`, líneas 58–119)
  - `backend-tutoria/src/services/directorio.service.js` (líneas 129–130, 318)
- **Detalle:** `valoraciones.service.js` inserta, actualiza o elimina filas en `valoraciones`, pero **nunca recalcula ni actualiza** `perfiles_tutor.promedio` ni `perfiles_tutor.totalResenas`. Mientras `resenas` y `ranking` (HU-6) calculan estadísticas dinámicas desde `valoraciones`, el directorio y ficha pública (HU-3: `GET /api/tutores`, `GET /api/tutores/:id`) leen `perfiles_tutor`, mostrando promedios y conteos obsoletos o en `0`.

### [BE-05] `POST /api/sesiones` (HU-4) no valida la disponibilidad declarada ni excepciones del tutor
- **Archivo:** `backend-tutoria/src/services/sesiones.service.js` (líneas 168–224)
- **Detalle:** Al solicitar sesión, el backend verifica estado del tutor, curso, modalidad y solapamiento con otras sesiones, pero **no consulta `BloqueDisponibilidad`**. Mediante petición REST directa, un estudiante puede solicitar sesiones en días/horas donde el tutor no atiende o registró una excepción `no-disponible`.

### [BE-06] Detección de solapamiento omite sesiones en estado `'horario-propuesto'`
- **Archivo:** `backend-tutoria/src/repositories/sesiones.repository.js` (línea 185) vs `directorio.repository.js` (línea 46) y `tutores.repository.js` (línea 296)
- **Detalle:** `sesionesDeUsuariosEnFecha` solo filtra `estado: { [Op.in]: ['programada', 'pendiente'] }`. Si una sesión `programada` pasa a `horario-propuesto` (reprogramación pendiente), su bloque original sigue reservado por si la propuesta se rechaza (`rechazarPropuesta` la devuelve a `programada`), pero al excluir `'horario-propuesto'` otra solicitud puede reservar el mismo bloque y causar doble reserva.

### [BE-07] `GET /api/sesiones/:codigo/hu5` asume `rol = 'estudiante'` por defecto si no se envía query `?rol=tutor`
- **Archivos:**
  - `backend-tutoria/src/services/hu5.service.js` (líneas 134–139)
  - `backend-tutoria/src/controllers/hu5.controller.js` (líneas 8–10)
- **Detalle:** Si un tutor consulta `GET /api/sesiones/:codigo/hu5` sin `?rol=tutor`, busca `{ codigo, estudianteId: usuario.id }` y devuelve `404 Sesión no encontrada.`; si la cuenta solo tiene rol `['tutor']`, `GET /api/sesiones/hu5` sin `?rol=tutor` devuelve `403`.

### [BE-08] Validación débil de `ciclo` en `validacionesUsuario.js` y desalineación de `duracionRealMin` en borrador HU-5
- **Archivos:**
  - `backend-tutoria/src/utils/validacionesUsuario.js` (líneas 57, 102): `const ciclo = Number(datos.ciclo);` acepta booleanos (`Number(true) === 1`) y cadenas vacías antes de coerción si no se valida el tipo.
  - `backend-tutoria/src/services/hu5.service.js` (líneas 66–70) vs `PROYECTO/src/context/SesionesProvider.jsx` (línea 210): en backend, guardar borrador con `duracionRealMin: 0` devuelve `400` (`min 15`), mientras en frontend `CerrarSesion.jsx` / `SesionesProvider.jsx` validan reglas distintas entre borrador local y remoto.

### [BE-09] `migrate-all.js` no migra sesiones y las pruebas de BD fallan en paralelo por `sequelize.sync()`
- **Archivos:**
  - `backend-tutoria/src/data/migrate-all.js`: no invoca `migrateSesiones()`.
  - `backend-tutoria/src/data/migrate-sesiones.js` (línea 8, 26–28): no carga cierres ni valoraciones semilla (`hu5-semilla.json` / `ValoracionMock.json`).
  - `backend-tutoria/src/tests/directorio.test.js` (línea 61) y `valoraciones.test.js` (línea 75): llaman a `sequelize.sync()` en paralelo en lugar de `migrarEsquemaHu5()`, lo que falló con `SequelizeDatabaseError: column "fecha" does not exist` al ejecutarse en paralelo sobre el esquema previo.

### [BE-10] `DeprecationWarning` de `pg` en peticiones concurrentes de cierre (`hu5.test.js`)
- **Archivo:** `backend-tutoria/src/tests/hu5.test.js` (línea 110) / pool Sequelize
- **Detalle:** Al ejecutar cierres concurrentes sobre Postgres, Node emite `(node:...) DeprecationWarning: Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0`.

---

## 5. Irregularidades y Bugs de Integración en el Frontend (`PROYECTO`)

### [FE-01] `ModalProponerHorario` usa fechas y disponibilidad hardcodeadas de noviembre de 2026 (siempre vencidas)
- **Archivo:** `PROYECTO/src/components/ModalProponerHorario.jsx` (líneas 7–25)
- **Detalle:** Define `const DIAS = [{ etiqueta: "Lun 16", fecha: "2026-11-16" }, ...]` y `const DISPONIBILIDAD = { ... }` estáticos en lugar de consultar `GET /api/tutores/:id/disponibilidad`.
- **Impacto:** Desde diciembre de 2026 en adelante, **todas las fechas de la grilla están en el pasado**, por lo que cualquier intento de proponer horario o reprogramar es rechazado por el backend (`422 Elige un horario posterior al momento actual`). Tampoco refleja horarios reales ni excepciones del tutor.

### [FE-02] Datos partidos entre API HU-4 (`useSesiones(id)`), API HU-5 (`useHu5Remota`) y `localStorage` (`SesionesProvider`)
- **Archivos:**
  - `PROYECTO/src/hooks/useSesiones.js` (líneas 64–74)
  - `PROYECTO/src/context/SesionesProvider.jsx` (líneas 19, 29–80, 157–159)
  - `PROYECTO/src/pages/MisSesiones.jsx` (líneas 19–22, 107–109)
- **Detalle:**
  - `useSesiones(usuarioId)` lee sesiones de HU-4 (`sesionesApi.js`), pero intenta obtener `cierre`, `estadoFinal` y `material` de `contexto.sesiones` (`localStorage` demo) en vez de leer `contexto.hu5` (backend real).
  - En `DetalleSesion.jsx` (línea 163), `Material compartido ({sesion.cierre?.material.length ?? 0})` siempre mostrará `0` para sesiones reales de BD.
  - `SesionesProvider` sigue cargando datos demo locales (`cargarDatosDemo()`) e inyectando `usuariosDemo` en `AutenticacionProvider.jsx` (líneas 40–43).
  - `ModalSolicitud.jsx` (línea 18) ignora `errorCarga` de `useSesiones(estudianteId)` y no muestra aviso si falla la carga de agenda.

### [FE-03] `Home` (`TutoresDestacados`) muestra `tutores.json` estático en vez de consultar la API real
- **Archivos:**
  - `PROYECTO/src/context/TutoresContext.jsx` (línea 8: `useState(datosTutores)`)
  - `PROYECTO/src/components/TutoresDestacados.jsx` (línea 6)
- **Detalle:** La página de inicio nunca consulta `GET /api/tutores`; muestra siempre el JSON local. Los cambios hechos por tutores en el backend (activar/desactivar perfil, cambiar cursos, nuevo tutor) no se reflejan en `/`.

### [FE-04] Pantalla de carga infinita en `MisCursosTutor` cuando el usuario aún no activó su perfil de tutor
- **Archivo:** `PROYECTO/src/pages/MisCursosTutor.jsx` (línea 204)
- **Detalle:** `if (cargando || (!tutor && usuario))` permanece verdadero indefinidamente si un usuario accede sin `miPerfil` cargado (`404`), mostrando `"Cargando cursos..."` para siempre en vez de mostrar el estado vacío / enlace para activar perfil.

### [FE-05] Navegación de `Header` rota para el rol `coordinador`
- **Archivo:** `PROYECTO/src/components/Header.jsx` (líneas 39–59, 132–153)
- **Detalle:** Cuando inicia sesión un `coordinador`, el menú superior muestra enlaces a `Mis sesiones`, `Historial` y `Mis calificaciones` (restringidos a estudiante/tutor, devuelven `"Acceso denegado"` o error en `useHu5Remota`), y muestra ambos botones `Estudiante`/`Tutor` deshabilitados.

### [FE-06] Fallbacks engañosos y etiquetas inconsistentes en tarjetas de tutores
- **Archivos:**
  - `PROYECTO/src/pages/Directorio.jsx` (líneas 297–298): fallback `4.5` y `totalSesiones={tutor.perfilTutor?.totalResenas ?? 20}`.
  - `PROYECTO/src/components/TutoresDestacados.jsx` (líneas 37–38): fallback `4.8` y `totalSesiones={perfil.totalResenas ?? 25}`.
  - `PROYECTO/src/pages/DetalleTutor.jsx` (línea 96): fallback `"4.7"`.
  - `PROYECTO/src/components/TarjetaTutor.jsx` (líneas 31, 84): imprime `sesiones` / `ses.` usando como dato `totalResenas`.
- **Detalle:** Si un tutor nuevo tiene `0` reseñas o `null`, muestra métricas falsas o etiqueta las reseñas como sesiones.

### [FE-07] Sin timeout HTTP en `services/api.js` ni `api/sesionesApi.js` y `DetalleSesion.jsx` vulnerable a `propuesta` nula
- **Archivos:**
  - `PROYECTO/src/services/api.js` (línea 19) y `PROYECTO/src/api/sesionesApi.js` (línea 22): `fetch` sin `AbortSignal.timeout(...)`, deja peticiones colgadas indefinidamente si la red o el servidor no responden.
  - `PROYECTO/src/pages/DetalleSesion.jsx` (línea 72): `sesion.estado === "horario-propuesto" && propuesta.propuestoPor !== rol` falla con `TypeError` si `horarioAlternativo` es `null`.

---

## 6. Errores de Linter, Pruebas Rotas, Código Muerto e Indentación / Formato

### [FMT-01] `npm run lint` falla con 140 errores por carpeta residual `PROYECTO/frontend/`
- **Archivos:**
  - `PROYECTO/eslint.config.js` (línea 8: solo ignora `['dist']`, no `['dist', 'frontend']`)
  - Carpeta residual `PROYECTO/frontend/dist/assets/index-CUgw2KHC.js` (138 errores ESLint)
- **Errores reales de ESLint en `PROYECTO/src/`:**
  - `PROYECTO/src/api/sesionesApi.js` (línea 34): `error The value assigned to 'datos' is not used in subsequent statements (no-useless-assignment)`.
  - `PROYECTO/src/context/AutenticacionProvider.jsx` (línea 207): `error Empty block statement (no-empty)`.
  - **4 warnings `react-hooks/exhaustive-deps`:**
    - `PROYECTO/src/hooks/useTutores.js` (línea 66)
    - `PROYECTO/src/pages/DisponibilidadTutor.jsx` (línea 122)
    - `PROYECTO/src/pages/MiPerfilTutor.jsx` (línea 62 — además puede dejar desincronizados los campos del formulario si el perfil cambia tras la carga inicial)
    - `PROYECTO/src/pages/MisCursosTutor.jsx` (línea 74)

### [FMT-02] Indentación rota y desalineación severa en archivos específicos
- `PROYECTO/src/pages/MiCuenta.jsx`:
  - Líneas 34–41 (`esCoordinador` con 2 espacios, `const camposVisibles` con 4 espacios y cierre `)` mal alineado).
  - Líneas 115–127 (`const cambios = {` con 6 espacios, propiedades internas con 2 espacios, `if (!esCoordinador)` en columna 0 dentro de `try`).
- `backend-tutoria/src/repositories/tutores.repository.js`:
  - Líneas 19–21 (`transaccion(callback)` tiene `return` a 2 espacios y llave de cierre `}` en columna 0 dentro de la clase).
- `PROYECTO/src/pages/CerrarSesion.jsx`:
  - Líneas 420 y 448 (`<div className="hu5-field-meta...` y `<span className="hu5-counter...` indentados a 14 espacios en vez de 16).
- `PROYECTO/src/components/ModalSolicitud.jsx` (líneas 143–144) y `ModalProponerHorario.jsx` (líneas 112–113): llaves de cierre de template literal desalineadas.

### [FMT-03] Inconsistencia de estilo de indentación (2 espacios vs 4 espacios), saltos iniciales y EOF sin newline
- **Mezcla de indentación de 4 espacios frente al estándar de 2 espacios del proyecto:**
  - En `backend-tutoria`: `app.js` usa 2 espacios, pero **4 espacios** en `src/controllers/sesiones.controller.js`, `src/data/migrate-sesiones.js`, `src/middlewares/asyncHandler.js`, `src/middlewares/autenticar.js`, `src/models/TrazabilidadSesion.js`, `src/repositories/sesiones.repository.js`, `src/routes/authDemo.routes.js`, `src/services/errorNegocio.js`, `src/services/reglasSesion.js`, `src/services/sesiones.service.js`, `src/tests/generarToken.js`, `src/tests/reglasSesion.test.js`, `src/tests/sesiones.service.test.js`.
  - En `PROYECTO`: la mayoría usa 2 espacios, pero `src/api/sesionesApi.js` usa **4 espacios**.
- **Archivos sin salto de línea final (EOF):**
  - `backend-tutoria/src/controllers/autenticacion.controller.js`
  - `backend-tutoria/src/controllers/tutores.controller.js`
  - `backend-tutoria/src/models/InvitacionCoordinador.js`
  - `backend-tutoria/src/repositories/invitaciones.repository.js`
  - `backend-tutoria/src/repositories/tutores.repository.js`
  - `backend-tutoria/src/scripts/generarInvitacion.js`
  - `backend-tutoria/src/services/invitaciones.service.js`
  - `backend-tutoria/src/tests/pruebasHU1.http`
- **Líneas en blanco iniciales o dobles líneas en blanco innecesarias:**
  - Línea en blanco al inicio del archivo (línea 1 vacía): `usuarios.controller.js`, `RecuperacionContrasena.js`, `recuperacion.repository.js`, `usuarios.repository.js`, `autenticacion.routes.js`, `usuarios.routes.js`, `autenticacion.service.js`, `recuperacion.service.js`, `tutores.service.js`, `usuarios.service.js`, `App.jsx`, `Header.jsx`, `RutaPrivada.jsx`, `AutenticacionProvider.jsx`, `TutoresContext.jsx`, `useTutores.js`, `DisponibilidadTutor.jsx`, `MiCuenta.jsx`, `MiPerfilTutor.jsx`, `MisCursosTutor.jsx`, `RecuperarContrasena.jsx`, `RegistroCoordinador.jsx`, `RestablecerContrasena.jsx`, `autenticacionService.js`, `tutoresService.js`, `autenticacion.js`.
  - Dobles líneas en blanco (`\n\n\n`): `PROYECTO/src/pages/Login.jsx`, `MisSesiones.jsx`, `Solicitudes.jsx`, `PROYECTO/src/utils/texto.js`.

### [FMT-04] Rutas/imports muertos o desactualizados en tests y documentación interna
- `backend-tutoria/src/tests/autenticacion.test.js` está vacío (0 bytes).
- `backend-tutoria/package.json` carece de script `"test"` unificado secuencial y no ejecuta pruebas HTTP para HU-1, HU-2 ni HU-4.
- `PROYECTO/tests/hu4-hu5-integracion.test.mjs` y `PROYECTO/tests/hu4-reglas.test.mjs` mantienen en texto fuente el patrón reemplazado `../data/tutores.json` / `../data/estudiantes.json` (solo funcionan mediante reemplazo regex con `src/data/`).
- `backend-tutoria/README.md` y comentarios en `app.js` / `authDemo.routes.js` aún documentan `authDemoRoutes` como temporal mientras HU-1 no exista, pese a que HU-1 ya está implementada.

---

## 7. Checklist de Validación para el Agente Revisor

> Marca cada casilla (`[x]`) únicamente después de implementar la corrección, probarla contra el servidor/cliente en ejecución y verificar que no introduce regresiones. (Para los pasos posteriores de despliegue en Vercel, seguir [deploy-vercel.md](./deploy-vercel.md)).

### Bloque A — Errores Críticos de Comunicación REST API
- [x] **[API-01]** Invertir el orden en `backend-tutoria/app.js` para montar `hu5Routes` **antes** que `sesionesRoutes` en `/api/sesiones`, verificando que `GET /api/sesiones/hu5` responda `200`/`403` (nunca `404` por `:codigo`) y que `npm run test:hu5` pase 9/9.
- [x] **[API-02]** Unificar `VITE_API_URL` entre `PROYECTO/src/services/api.js` y `PROYECTO/src/api/sesionesApi.js` (hacer que `sesionesApi.js` reutilice `services/api.js` o normalice `/api` sin generar `/api/api/...`).
- [x] **[API-03]** Eliminar la llamada a `POST /api/auth/demo` en `PROYECTO/src/api/sesionesApi.js` y usar el JWT real de `localStorage`/`sessionStorage` emitido por `/api/auth/login`.
- [x] **[API-04]** Retirar `backend-tutoria/src/routes/authDemo.routes.js` y su montaje en `app.js` (o corregir su import a `../services/errorNegocio.js` por portabilidad case-sensitive en Linux).
- [x] **[API-05]** Corregir `FRONTEND_DATA_DIR` en `backend-tutoria/src/data/seedHelper.js` (`../../../PROYECTO/src/data`) y verificar ejecución de `npm run migrate` y `node src/data/migrate-sesiones.js` sin `RUTA_SEMILLA`.

### Bloque B — Seguridad de Sesiones, Estabilidad y Manejo de Errores HTTP
- [x] **[SEC-01]** En `PROYECTO/src/context/AutenticacionProvider.jsx`, limpiar el token solo cuando `error.status === 401 || error.status === 403`; mostrar aviso de reconexión/reintento ante `502`/`503`/`504` o errores de red sin cerrar sesión.
- [x] **[SEC-02]** Configurar `cors({ origin: ... })` en `backend-tutoria/app.js` usando `FRONTEND_URL` (permitiendo `localhost` en desarrollo y orígenes autorizados).
- [x] **[SEC-03]** Evaluar invalidación de JWT al cambiar/restablecer contraseña o cerrar sesión (p. ej. `tokenVersion` en `Usuario` verificado en el middleware de autenticación).
- [x] **[SEC-04]** Unificar los middlewares `autenticar.js`, `usuarioAutenticado.js` y `estudianteAutenticado.js` (mismo esquema de payload `sub`/`id`, exigencia de `exp`, `Cache-Control: no-store`, y `req.usuario` / `req.usuarioId` consistentes). Actualizar `src/tests/generarToken.js` para incluir `sub`.
- [x] **[SEC-05]** Agregar manejador JSON `404` para rutas no encontradas en `backend-tutoria/app.js` y mejorar `errorHandler.js` para ocultar mensajes internos en errores `500`, mapear `SyntaxError` (JSON inválido) a `400` limpio, mapear caídas de PostgreSQL (`SequelizeConnectionError`) a `503`, y loggear errores inesperados.
- [x] **[SEC-06]** Validar `body` como objeto plano en `recuperacion.service.js` e `invitaciones.service.js` para evitar `500` cuando se envía `null` o arreglo JSON.
- [x] **[SEC-07]** Añadir cabeceras de seguridad (`helmet`) y rate limiting en rutas de autenticación (`/api/auth/login`, `/recuperar`, `/restablecer`, `/registro`).

### Bloque C — Bugs Funcionales y Contrato Backend ↔ Frontend
- [x] **[BE-01]** Eliminar la línea duplicada `app.use('/api/tutores', tutoresRoutes);` en `backend-tutoria/app.js`.
- [x] **[BE-02]** Corregir el correo de `u-001` en `PROYECTO/src/data/tutores.json` a un dominio `@aloe.ulima.edu.pe` válido, volver a migrar usuarios y comprobar login `200 OK` para `u-001`.
- [x] **[BE-03]** Permitir en `validacionesUsuario.js` rutas relativas seguras `/img/...` (o normalizar `fotoUrl`) y ajustar `<input type="url">` / validación en `MiCuenta.jsx` para que usuarios semilla puedan guardar cambios sin error `400`.
- [x] **[BE-04]** Actualizar `PerfilTutor.promedio` y `PerfilTutor.totalResenas` dentro de la misma transacción en `valoraciones.service.js` (`crear`, `actualizar`, `eliminar`) para que HU-3 y HU-6 muestren estadísticas consistentes.
- [x] **[BE-05]** Validar en `sesiones.service.js` (`solicitar` / `proponerHorario`) que el bloque solicitado pertenezca a la disponibilidad recurrente libre del tutor y no choque con excepciones `no-disponible`.
- [x] **[BE-06]** Incluir `'horario-propuesto'` en `sesiones.repository.js` (`sesionesDeUsuariosEnFecha`) para evitar doble reserva sobre el bloque original mientras una reprogramación está pendiente.
- [x] **[BE-07]** Permitir en `hu5.service.js` (`detalle`) detectar automáticamente si el usuario autenticado es `tutor` o `estudiante` de la sesión cuando no se envía `?rol=`.
- [x] **[BE-08]** Endurecer la validación de `ciclo` en `validacionesUsuario.js` (rechazar `""`, `null`, booleanos) y alinear validación de `duracionRealMin` en borradores entre frontend y backend.
- [x] **[BE-09]** Hacer que `directorio.test.js` y `valoraciones.test.js` usen `migrarEsquemaHu5()` (o un setup secuencial compartido) para evitar `column "fecha" does not exist` al correr `node --test src/tests/*.test.js`.
- [x] **[BE-10]** Revisar llamadas concurrentes en `hu5.test.js` / pool de `sequelize` para eliminar el `DeprecationWarning` de `pg`.
- [x] **[FE-01]** Reemplazar los datos hardcodeados de noviembre 2026 en `PROYECTO/src/components/ModalProponerHorario.jsx` por consulta real a `GET /api/tutores/:id/disponibilidad` + navegación semanal.
- [x] **[FE-02]** Unificar el origen de estado de sesiones en `useSesiones.js` y `SesionesProvider.jsx` para que `MisSesiones`, `DetalleSesion`, `Solicitudes` y `ModalSolicitud` lean cierres/materiales reales de HU-5 y muestren errores de carga (`errorCarga`) en lugar de depender de `localStorage` demo.
- [x] **[FE-03]** Hacer que `TutoresDestacados.jsx` / `TutoresContext.jsx` cargue los tutores destacados desde `GET /api/tutores` en lugar de usar `tutores.json` estático.
- [x] **[FE-04]** Corregir la condición de carga infinita en `PROYECTO/src/pages/MisCursosTutor.jsx` (línea 204) cuando `miPerfil` es `null`.
- [x] **[FE-05]** Ajustar enlaces y selector de rol en `PROYECTO/src/components/Header.jsx` para cuentas con rol `coordinador`.
- [x] **[FE-06]** Eliminar promedios/conteos ficticios de fallback (`4.5`, `4.7`, `4.8`, `20`, `25`) en `Directorio.jsx`, `DetalleTutor.jsx` y `TutoresDestacados.jsx`, y corregir la etiqueta `sesiones`/`reseñas` en `TarjetaTutor.jsx`.
- [x] **[FE-07]** Agregar timeout HTTP (`AbortSignal.timeout`) en `services/api.js` / `sesionesApi.js` y usar optional chaining (`propuesta?.propuestoPor`) en `DetalleSesion.jsx`.

### Bloque D — Linter, Pruebas, Código Muerto e Indentación
- [x] **[FMT-01]** Eliminar la carpeta residual `PROYECTO/frontend/` (o añadirla a `eslint.config.js` ignores), corregir los errores de ESLint en `PROYECTO/src/api/sesionesApi.js` y `AutenticacionProvider.jsx`, y resolver los 4 warnings de `react-hooks/exhaustive-deps`. Validar `npm run lint` con **0 errores y 0 warnings**.
- [x] **[FMT-02]** Corregir la indentación rota en `PROYECTO/src/pages/MiCuenta.jsx`, `backend-tutoria/src/repositories/tutores.repository.js`, `CerrarSesion.jsx`, `ModalSolicitud.jsx` y `ModalProponerHorario.jsx`.
- [x] **[FMT-03]** Estandarizar estilo (indentación de 2 espacios, fin de línea LF con newline final, eliminar líneas en blanco al inicio y dobles líneas en blanco) en ambos repositorios.
- [x] **[FMT-04]** Implementar pruebas de integración HTTP reales en `backend-tutoria/src/tests/autenticacion.test.js` (HU-1), pruebas HTTP para HU-2 y HU-4, y agregar script `"test"` secuencial en `backend-tutoria/package.json`.

### Validación Final Local (Previo a Commit y Paso a `deploy-vercel.md`)
- [x] Ejecutar `npm test` (secuencial) en `backend-tutoria` con **100% de pruebas aprobadas**.
- [x] Ejecutar `npm run lint`, `npm run build` y `node --test tests/*.test.mjs` en `PROYECTO` con **0 errores**.
- [x] Probar flujo completo en local (Frontend + Backend): Registro -> Login -> Editar `MiCuenta` -> Activar/editar Perfil Tutor, Cursos y Disponibilidad -> Listar Directorio y Ficha Pública -> Solicitar sesión -> Proponer nuevo horario -> Aceptar -> Cerrar sesión y subir material (HU-5) -> Calificar, editar calificación y ver Reseñas/Ranking (HU-6) -> Logout.
