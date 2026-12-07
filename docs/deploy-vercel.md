# Guía de preparación y despliegue en Vercel (Proyecto Universitario)

Este documento resume **qué revisar y qué adaptar** en el proyecto (**Backend:** `backend-tutoria` y **Frontend:** `PROYECTO`) para desplegarlo correctamente en **Vercel + Neon (Serverless Postgres)** siguiendo la práctica dirigida del curso, cuidando las buenas prácticas de seguridad y la estabilidad para la exposición final.

---

## 1. Diferencias clave frente a la guía de clase

La guía del curso asume una plantilla básica de un solo repositorio simple (`/config/database.js` con `DATABASE_URL`, `/sql/inserts.sql` y `/src/api/base.js`). En nuestro caso, el proyecto es una aplicación completa separada en **dos repositorios**:

- **Backend (`backend-tutoria`)**: Node.js + Express + Sequelize + PostgreSQL.
- **Frontend (`PROYECTO`)**: React + Vite + React Router (`BrowserRouter`).

Por ello, antes de importar los repositorios en Vercel o hacer Fork, es necesario revisar y ajustar algunos puntos específicos.

---

## 2. Seguridad: evitar exponer secretos en el repositorio

> [!IMPORTANT]
> Aunque la guía de laboratorio sugiere pegar temporalmente la cadena de conexión en código para probar en local, **nunca se deben subir credenciales reales a GitHub**, especialmente en un repositorio que será revisado o forkeado para la exposición.

### Qué revisar antes de hacer `git push`

1. **Archivo `.env` fuera del control de versiones**
   - Verifica que `.gitignore` incluya `.env` y `.env.*` (ya configurado tanto en `backend-tutoria/.gitignore` como en `PROYECTO/.gitignore`).
   - Comprueba con `git status` que ningún `.env` esté siendo rastreado antes de hacer commit.
2. **No hardcodear secretos en el código**
   - No pegues la `DATABASE_URL` de Neon directamente en `src/config/database.js`.
   - No pegues claves reales en `JWT_SECRET` ni en `.env.example` (este último debe contener solo nombres de variables y valores de ejemplo ficticios).
   - No subas archivos de prueba con tokens reales generados manualmente.
3. **Uso correcto de variables de entorno en Vercel**
   - Todas las credenciales sensibles (`DATABASE_URL`, `JWT_SECRET`) se configuran únicamente en el panel **Project Settings → Environment Variables** de Vercel (y localmente en tu `.env` ignorado por Git).
4. **Simulación de correo y scripts de desarrollo**
   - En `src/services/recuperacion.service.js`, los enlaces de recuperación solo se imprimen en consola si `NODE_ENV !== 'production'` y `SIMULAR_CORREO === 'true'`. En Vercel no actives `SIMULAR_CORREO`.
   - Los scripts `src/data/seed-hu5.js` y `src/tests/generarToken.js` bloquean su ejecución cuando `NODE_ENV === 'production'`.
5. **Qué hacer si se filtra un secreto por error**
   - No basta con borrarlo en un commit posterior (queda en el historial de Git). Si se llega a subir la `DATABASE_URL` o el `JWT_SECRET` a GitHub, **rota/regenera** la contraseña en Neon o cambia el valor de `JWT_SECRET` en Vercel inmediatamente.
6. **Cuentas de prueba para la exposición**
   - Las semillas (`src/data/migrate-usuarios.js` y `src/data/seed-hu5.js`) cargan usuarios demo con contraseña inicial `Tutorias2026!` (por ejemplo `20240930@aloe.ulima.edu.pe` como estudiante y `sebastian.rojas@aloe.ulima.edu.pe` como tutor). Son útiles para demostrar el sistema al profesor; solo ten presente explicar que son datos semilla académicos.

---

## 3. Cambios necesarios en el Backend (`backend-tutoria`)

### 3.1. Conexión a Neon (`src/config/database.js`) — **Obligatorio**

Actualmente `src/config/database.js` solo lee variables separadas (`DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`) y **no configura SSL**.

- **Problema en Vercel/Neon:** Neon entrega una única variable `DATABASE_URL` (formato `postgres://...`) y exige conexión cifrada **SSL**. Además, en entornos Serverless conviene acotar el pool de Sequelize para no agotar conexiones ni provocar timeouts.
- **Cambio requerido:** adaptar `src/config/database.js` para que:
  - Si existe `process.env.DATABASE_URL`, inicialice `new Sequelize(process.env.DATABASE_URL, { dialect: 'postgres', logging: false, pool: { max: 5, min: 0, idle: 10000, acquire: 30000 }, dialectOptions: { ssl: { require: true, rejectUnauthorized: false } } })`.
  - Si no existe (desarrollo local tradicional), mantenga el fallback con `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` y `DB_PORT`.

### 3.2. Entrypoint Serverless para Vercel (`index.js` vs `app.js`) — **Obligatorio**

Actualmente `package.json` define `"main": "index.js"`, pero `index.js` llama directamente a `app.listen(PORT, ...)` y **no exporta `app`**, mientras que `app.js` sí hace `export default app;`.

- **Problema en Vercel:** Vercel ejecuta backends Express como **Serverless Functions** (sobre Linux, sistema de archivos **case-sensitive**), por lo que necesita recibir la instancia `app` exportada, no debe quedarse bloqueado escuchando un puerto con `app.listen(...)` ni ejecutar `migrarEsquemaHu5()` en cada cold start.
- **Cambio requerido (elegir una opción limpia):**
  - **Opción recomendada:** crear `api/index.js` que reexporte `app` desde `../app.js` junto con un `vercel.json` que enrute todas las peticiones hacia `/api/index.js`, manteniendo `index.js` sin cambios para `npm run dev` en local; **o**
  - Exportar `app` desde el entrypoint principal y ejecutar `app.listen(...)` y `migrarEsquemaHu5()` solo cuando no esté corriendo en Vercel (por ejemplo `if (!process.env.VERCEL)`).
- **Detalles adicionales detectados para el runtime Linux / Proxy de Vercel:**
  - Si `app.js` se despliega detrás del proxy inverso de Vercel y se agrega rate limiting o lectura de IP cliente, configurar `app.set('trust proxy', 1)`.
  - Verificar que ningún archivo importado desde `app.js` tenga diferencias de mayúsculas/minúsculas (por ejemplo, `src/routes/authDemo.routes.js` importa `../services/ErrorNegocio.js` en lugar de `../services/errorNegocio.js`, lo cual falla en Linux con `ERR_MODULE_NOT_FOUND` si el archivo sigue montado).
  - Asegurar que el manejador de errores (`src/middlewares/errorHandler.js`) no exponga trazas/mensajes internos de BD en `500` y devuelva `503` si falla la conexión a Neon, además de un manejador JSON `404` para rutas inexistentes.

### 3.3. Creación de tablas y carga de datos (no existe `/sql/inserts.sql`) — **Muy importante**

A diferencia de la plantilla de la guía, este backend no usa un archivo `/sql/inserts.sql` para pegar en el SQL Editor de Neon:

- El esquema se crea con Sequelize (`migrarEsquemaHu5()` en `src/data/migrate-esquema-hu5.js`).
- Los datos semilla se cargan con scripts Node en `src/data/`:
  - `npm run migrate` (`src/data/migrate-all.js`): crea tablas y migra usuarios, perfiles de tutor, cursos y disponibilidad.
  - `node src/data/migrate-sesiones.js`: migra sesiones de ejemplo y su trazabilidad (no está incluido en `migrate-all.js`).
  - `npm run seed:hu5` (`src/data/seed-hu5.js`): crea sesiones adicionales para probar cierres y materiales (HU-5).

> [!NOTE]
> `src/data/seedHelper.js` actualmente apunta por defecto a `../../../frontend/src/data` (carpeta inexistente en este workspace; la real es `../../../PROYECTO/src/data`). Mientras no se corrija en código, al ejecutar las migraciones desde tu PC local hacia Neon debes pasar `RUTA_SEMILLA=../PROYECTO/src/data` (por ejemplo: `RUTA_SEMILLA=../PROYECTO/src/data npm run migrate`), nunca dentro del servidor desplegado en Vercel.

### 3.4. Variables de entorno requeridas en Vercel (Backend)

Además de `DATABASE_URL` (indicada en la guía), este backend requiere obligatoriamente `JWT_SECRET`:

| Variable | Obligatoria | Descripción |
| --- | --- | --- |
| `DATABASE_URL` | Sí | Cadena de conexión de Neon Postgres (Vercel Storage). |
| `JWT_SECRET` | Sí | Clave secreta larga y aleatoria para firmar/verificar tokens JWT. Sin ella, `/api/auth/login` responde `503` y las rutas protegidas `500`. |
| `FRONTEND_URL` | Opcional | URL del frontend desplegado (usada por `src/scripts/generarInvitacion.js` para enlaces de registro de coordinador; si falta, usa `http://localhost:5173`). |
| `NODE_ENV` | Recomendada | `production` en el entorno desplegado. |

### 3.5. CORS y dependencia `bcrypt`

- **CORS:** `app.js` actualmente usa `app.use(cors())` abierto, lo que permite probar rápido desde cualquier URL de Vercel (incluidos Previews). Para endurecerlo de cara a producción/exposición, restringir `origin` mediante `FRONTEND_URL` (admitiendo orígenes separados por coma o regex de previews si se usan).
- **Token demo (`PERMITIR_TOKEN_DEMO`):** no definir `PERMITIR_TOKEN_DEMO=true` en las variables de entorno de Vercel (idealmente retirar `authDemo.routes.js` antes del despliegue).
- **`bcrypt` (`^6.0.0`):** es una dependencia con binarios nativos. Suele instalarse sin problema en Vercel (Linux x64), pero conviene revisar el log del primer build; si llegara a fallar la compilación nativa, la alternativa directa es `bcryptjs`.

---

## 4. Cambios necesarios en el Frontend (`PROYECTO`)

### 4.1. Conexión al Backend (`VITE_API_URL`) — **Obligatorio**

En `PROYECTO` no existe `/src/api/base.js`. Todas las peticiones pasan por `src/services/api.js`:

```js
const BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:3001/api'
).replace(/\/$/, '');
```

- **Qué configurar en Vercel:** en las **Environment Variables** del proyecto Frontend, agregar:
  - Nombre: `VITE_API_URL`
  - Valor: `https://<tu-backend>.vercel.app/api`
- **Detalle crítico:** el valor debe terminar en **`/api`** (sin barra final), porque los servicios en `src/services/*` llaman a rutas como `/auth/login`, `/tutores`, `/sesiones/hu5`, `/valoraciones`, etc.
- **Atención con `src/api/sesionesApi.js` (HU-4):** actualmente `sesionesApi.js` lee `VITE_API_URL` asumiendo que **no** termina en `/api` y antepone `/api/...` (generando `/api/api/sesiones` en producción). Asegúrate de que la corrección de errores previa al despliegue ya haya unificado `sesionesApi.js` con `src/services/api.js`.
- **Cold starts y timeouts en Vercel:** agregar timeout razonable en `fetch` (`AbortSignal.timeout`) y verificar que `AutenticacionProvider` no borre la sesión del navegador si el backend responde `502`/`503`/`504` durante un cold start.

### 4.2. Rewrites para React Router (`vercel.json`) — **Obligatorio**

`src/App.jsx` usa `BrowserRouter` con rutas como `/login`, `/tutores`, `/mis-sesiones`, `/sesiones`, etc. En Vercel, si no existe configuración de reescritura para SPA, recargar la página (`F5`) o abrir directamente cualquier ruta distinta de `/` devuelve un **error 404**.

- **Cambio requerido:** crear `PROYECTO/vercel.json` con rewrite hacia `/index.html`:

```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

### 4.3. Build y archivos estáticos

- `PROYECTO/package.json` ya incluye `"build": "vite build"` y Vercel detecta Vite automáticamente (directorio de salida `dist`).
- Las fotos de tutores (`/img/u-001.jpg`, etc.) ya están ubicadas en `PROYECTO/public/img/`, por lo que Vite las incluirá en el build final.
- Las carpetas locales `dist/` y `frontend/` no deben subirse ni quedar en el build; además conviene corregir o ignorar `PROYECTO/frontend/` en `eslint.config.js` si Vercel ejecuta lint o checks previos al deploy.
- Nota de rendimiento del bundle: `vite build` actualmente genera un chunk JS de `529.57 kB` (superior al umbral de 500 kB); opcionalmente se puede aplicar code splitting con `React.lazy` antes o después del despliegue.

---

## 5. Flujo recomendado de Git (Fork vs. Repositorio propio) y orden de despliegue

### ¿Cuándo hacer el Fork?

- **Si el repositorio ya pertenece a tu propia cuenta de GitHub** (por ejemplo `backend-tutoria` si tu usuario es el dueño): no necesitas hacer Fork (GitHub no permite forkear a la misma cuenta). Impórtalo directo en Vercel o trabaja en una rama dedicada (ej. `deploy/vercel`) si quieres aislar los cambios de despliegue.
- **Si el repositorio pertenece a otra persona del equipo** (como `KiaraAbad/PROYECTO`) o no quieres alterar el repo original: termina primero las funcionalidades del proyecto, y luego haz **Fork** a tu cuenta personal (o agrega `vercel.json` en tu Fork si no deseas tocar el repo original).

### Orden sugerido de pasos

1. **Aplicar adaptaciones de código** en `backend-tutoria` (`database.js` con `DATABASE_URL` + SSL, entrypoint serverless) y en `PROYECTO` (`vercel.json`), verificando que no haya secretos en el código ni en Git.
2. **Crear la base de datos Neon** en **Vercel → Storage → Create Database → Neon (Serverless Postgres)** y copiar `DATABASE_URL`.
3. **Ejecutar migraciones y semillas desde local** apuntando en tu `.env` local a la `DATABASE_URL` de Neon:
   - `npm run migrate`
   - `node src/data/migrate-sesiones.js` (si deseas cargar las sesiones semilla)
   - Verificar en el panel **Tables** de Neon que todas las tablas y registros estén creados.
4. **Desplegar el Backend en Vercel:**
   - Importar el repositorio `backend-tutoria`.
   - Configurar `DATABASE_URL` y `JWT_SECRET` en Environment Variables.
   - Probar en el navegador o REST Client que `GET https://<tu-backend>.vercel.app/` y `GET https://<tu-backend>.vercel.app/api/health` respondan `200 OK` (`estado: "ok"`).
5. **Desplegar el Frontend en Vercel:**
   - Importar el repositorio `PROYECTO` (o tu Fork).
   - Configurar `VITE_API_URL=https://<tu-backend>.vercel.app/api`.
   - Desplegar y probar flujo completo.

---

## 6. Checklist rápido antes de exponer al profesor

- [ ] No hay archivos `.env`, contraseñas ni tokens reales visibles en ninguno de los dos repositorios en GitHub.
- [ ] `GET /api/health` del backend desplegado responde `200 OK` y `GET /api/tutores` devuelve datos reales desde Neon.
- [ ] Al entrar a la URL del frontend desplegado y recargar (`F5`) en `/tutores` o `/login` **no** aparece error 404.
- [ ] El inicio de sesión funciona desde el frontend desplegado (ej. `20240930@aloe.ulima.edu.pe` / `Tutorias2026!`) y mantiene la sesión al recargar.
- [ ] Las imágenes de los tutores (`/img/...`) cargan correctamente en producción.
- [ ] En caso de hacer cambios de último minuto en `VITE_API_URL` en Vercel, recordar hacer **Redeploy** del frontend (Vite inyecta las variables `VITE_*` en tiempo de compilación, no en tiempo de ejecución).
