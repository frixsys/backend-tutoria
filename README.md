# backend-tutoria
Backend de Tutorías entre Pares con Express, Sequelize y PostgreSQL.

## Configuración local

Instala las dependencias con `npm ci`. Copia `.env.example` a `.env`, apunta las variables `DB_*` a una base de datos PostgreSQL y configura `JWT_SECRET`. Arranca con `npm run dev`. El servidor crea las tablas que falten. `npm run migrate` carga los usuarios, perfiles, cursos y bloques semilla existentes.

## HU-5 Desarrollo y cierre

Las rutas usan el prefijo `/api/sesiones` y un token Bearer con `sub` igual al ID del usuario. El servidor comprueba el rol y la participación en PostgreSQL.

| Ruta | Acción |
| --- | --- |
| `GET /hu5?rol=tutor&curso=MA101&desde=2026-12-01&hasta=2026-12-31&estado=realizada` | Consulta las sesiones propias. Los filtros son opcionales y el rol predeterminado es estudiante. |
| `GET /:codigo/hu5?rol=estudiante` | Consulta el cierre y los materiales de una sesión propia. |
| `PUT /:codigo/hu5/borrador` | El tutor asignado guarda asistencia, duración, notas y pendientes parciales. |
| `POST /:codigo/hu5/cierre` | El tutor asignado confirma el cierre dentro de las 72 h posteriores al bloque, en hora de Lima. |
| `POST /:codigo/hu5/materiales` | Agrega un material con `titulo`, `url` HTTP/HTTPS y `descripcion` opcional. |
| `PUT /:codigo/hu5/materiales/:id` y `DELETE /:codigo/hu5/materiales/:id` | Edita o quita un material de la sesión. |
| `GET /hu5/resumen` | Devuelve minutos, sesiones realizadas, desglose por curso y cierres por mes del tutor autenticado. Admite filtros por curso y fechas. |

El cierre usa `asistenciaEstudiante`, `asistenciaTutor`, `duracionRealMin`, `notas` y `temasPendientes`. La API calcula el desenlace. Una realizada requiere notas y una duración de 15 a 240 minutos en pasos de 15. Una inasistencia suma cero minutos. Al confirmar se guardan el cierre, el estado de `sesiones` y la trazabilidad en una transacción. El estudiante ve las notas al publicarse el cierre y puede consultar los enlaces compartidos. Las sesiones canceladas conservan el material en lectura.

HU-4 y HU-5 comparten `/api/sesiones`, el modelo de agenda y `trazabilidad_sesion`. HU-5 recibe el mismo `codigo` que generó HU-4 y agrega el evento «Cierre registrado» al historial que devuelve el detalle de agenda. HU-6 consume `estado`, `finalizado`, `estadoFinal`, asistencia y `cerradoEn` para habilitar una valoración. Al arrancar, el servidor adapta las tablas existentes y copia a `trazabilidad_sesion` los eventos ya guardados en el formato anterior.

### Prueba local

1. Configura una base PostgreSQL de desarrollo y `JWT_SECRET`. Ejecuta `npm run seed:hu5` para cargar las cuentas de Sebastián y Joaquín y las sesiones de ejemplo. `TU-HU5-PROGRAMADA` comienza con el bloque ya terminado y está lista para cerrarse. Los datos existentes se conservan al volver a ejecutar la semilla.
2. Inicia el backend con `npm run dev`. Genera un token temporal con `npm run token:hu5 -- u-003` para Sebastián o `npm run token:hu5 -- u-101` para Joaquín.
3. En el frontend, configura `VITE_HU5_API_URL=http://localhost:3001` en `.env.local` antes de iniciar Vite. Ingresa con una de las cuentas de prueba. Abre `/sesiones/pruebas`, guarda el token de esa cuenta y vuelve a `/sesiones`.
4. Como tutor, guarda un borrador y confirma el cierre. Como estudiante, comprueba el historial, las notas y los enlaces. La semilla incluye sesiones para probar inasistencia, bloque futuro, plazo vencido y cancelación.

Ejecuta `npm run test:hu5` con una base de pruebas configurada. La prueba de integración solicita y acepta por la API de HU-4, simula el paso de la hora del bloque, cierra por la API de HU-5 y comprueba el estado y el evento en la agenda. La suite también verifica permisos, borrador privado, concurrencia, materiales, filtros, horas y compatibilidad con Valoraciones.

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
