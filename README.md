# backend-tutoria
Backend de Tutorías entre Pares con Express, Sequelize y PostgreSQL.

## Configuración local

Instala las dependencias con `npm ci`. Copia `.env.example` a `.env`, apunta las variables `DB_*` a una base de datos PostgreSQL y configura `JWT_SECRET`. Arranca con `npm run dev`. El servidor crea las tablas que falten. `npm run migrate` carga los usuarios, perfiles, cursos y bloques semilla existentes.

## HU-6 Valoraciones

Todas las rutas de la tabla usan el prefijo `/api/valoraciones`. Las rutas de estudiante requieren `Authorization: Bearer <token>`. El token se firma con HS256 y el `JWT_SECRET` del servidor, incluye en `sub` el `Usuario.id` y requiere un `exp` vigente. La API comprueba el estado y el rol en PostgreSQL.

| Método y ruta | Acceso | Comportamiento |
| --- | --- | --- |
| `POST /` | Estudiante | Registra una valoración de su propia sesión realizada con cierre finalizado y asistencia de ambas personas. Responde `201`. |
| `GET /mis-calificaciones?curso=MA101` | Estudiante | Lista sus valoraciones, de la más reciente a la más antigua. El código de curso es opcional. |
| `PATCH /:id` | Estudiante | Actualiza los campos enviados de una valoración propia. |
| `DELETE /:id` | Estudiante | Elimina una valoración propia. Responde `204`. |
| `GET /tutores/:tutorId/resenas?puntaje=5` | Público | Devuelve la ficha, la media, el total, la distribución por estrellas, el promedio por aspecto y el listado. El filtro afecta solo al listado. |
| `GET /ranking?curso=MA101&carrera=Ingeniería de Sistemas` | Estudiante | Ordena los tutores activos que ofrecen el curso por su promedio general y exige al menos cinco valoraciones registradas. La carrera es opcional y se compara con el nombre en el perfil de usuario. Los empates se ordenan por nombre. |

Cuerpo de `POST /`:

```json
{
  "sesionCodigo": "TU-2026-0184",
  "puntaje": 5,
  "aspectos": { "claridad": 5, "puntualidad": 4, "dominio": 5 },
  "comentario": "Excelente explicación."
}
```

El puntaje general y los tres aspectos son enteros del 1 al 5. El comentario es opcional y admite hasta 500 caracteres. En `PATCH` se puede enviar `puntaje`, `aspectos` o `comentario`. Si se envían aspectos, se incluyen los tres. El tutor y el curso se obtienen de la sesión y el autor del token. El campo `editableHasta` contiene la fecha y hora límite en ISO 8601. El plazo para crear, editar o eliminar es de siete días desde `cerradoEn`. PostgreSQL garantiza una valoración por sesión incluso ante solicitudes concurrentes.

Las reseñas y el ranking calculan sus estadísticas con las valoraciones persistidas. Las reseñas muestran el nombre y apellidos del autor, el curso y la fecha de la valoración. El promedio y el total iniciales de los perfiles semilla se conservan en sus campos existentes.

La API reutiliza `Usuario`, `PerfilTutor`, `CursoTutor` y `RepositoryBase` y registra las asociaciones en `src/models/relaciones.js`. Las tablas `sesiones` y `cierres_sesion` guardan los datos que HU-6 necesita para verificar la elegibilidad. Para probar manualmente la creación, se requiere una sesión y su cierre ya persistidos, así como un token válido del estudiante. La emisión del token y la escritura de sesiones y cierres corresponden a HU-1 y HU-4/HU-5.

## Pruebas

Apunta las variables `DB_*` a una base PostgreSQL de pruebas y ejecuta `npm run test:hu6`. La suite usa la API sobre HTTP, prepara sus propios registros y elimina esos registros al terminar. Cubre autorización, cierres válidos, altas concurrentes, plazo, listado personal, reseñas y ranking. El archivo [pruebas.http](src/tests/pruebas.http) incluye ejemplos para REST Client de Visual Studio Code.
