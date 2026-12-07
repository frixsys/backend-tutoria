# backend-tutoria

API REST de la plataforma **Tutorías entre Pares** (Universidad de Lima) desarrollada con Express, Sequelize y PostgreSQL.

## Conexión a la base de datos

1. Crea una base de datos en PostgreSQL (por ejemplo `tutorias_ulima`):
   ```sql
   CREATE DATABASE tutorias_ulima;
   ```
2. Cadena de conexión PostgreSQL de referencia (formato URI):
   ```text
   postgresql://postgres:postgres@localhost:5432/tutorias_ulima
   ```
3. Copia `.env.example` a `.env` y configura los parámetros correspondientes de la cadena de conexión, el secreto JWT y la URL del frontend:
   ```env
   PORT=3001
   DB_NAME=tutorias_ulima
   DB_USER=postgres
   DB_PASSWORD=postgres
   DB_HOST=localhost
   DB_PORT=5432
   JWT_SECRET=clave_secreta_desarrollo_cambiar_en_produccion
   FRONTEND_URL=http://localhost:5173
   ```

## Instalación, migración y ejecución

```bash
npm ci
npm run migrate   # Sincroniza tablas y carga usuarios, perfiles, cursos, disponibilidad y sesiones semilla
npm run dev       # Inicia la API en http://localhost:3001
```

Para ejecutar todas las pruebas automatizadas:

```bash
npm test
```

## Cuentas de prueba (semilla)

Todas las cuentas cargadas con `npm run migrate` comparten la contraseña inicial **`Tutorias2026!`**:

| Rol | ID | Correo institucional | Contraseña |
| --- | --- | --- | --- |
| Tutor / Estudiante | `u-003` | `sebastian.rojas@aloe.ulima.edu.pe` | `Tutorias2026!` |
| Tutor / Estudiante | `u-001` | `anita.alvarado@aloe.ulima.edu.pe` | `Tutorias2026!` |
| Estudiante | `u-101` | `20240930@aloe.ulima.edu.pe` | `Tutorias2026!` |
| Estudiante | `u-102` | `20241845@aloe.ulima.edu.pe` | `Tutorias2026!` |

Para registrar una cuenta con rol **Coordinador**, genera un enlace de invitación con:

```bash
node src/scripts/generarInvitacion.js coordinador@ulima.edu.pe
```

## Rutas principales de la API

| Prefijo | Descripción |
| --- | --- |
| `GET /api/health` | Verificación de estado de la API |
| `/api/auth` | Registro, login, recuperación de contraseña, `/me` y logout |
| `/api/usuarios` | Consulta y edición de cuenta (`/me`, `/me/contrasena`) |
| `/api/tutores` | Directorio público, disponibilidad semanal, perfil tutor, cursos y horarios |
| `/api/sesiones` | Agenda de sesiones, solicitudes, propuestas de horario, cierres y material compartido |
| `/api/valoraciones` | Calificaciones, reseñas de tutores y ranking por curso |
