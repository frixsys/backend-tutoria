# Historia de usuario 6 Valoraciones

La HU-6 de **Tutorías entre Pares** permite que un estudiante califique una sesión realizada, consulte y gestione sus valoraciones, lea las reseñas de un tutor y consulte el ranking por curso. La implementación está en el repositorio local `backend-tutoria`, en la rama `feature/HU-6`. Usa Express, Sequelize y PostgreSQL y sigue la estructura de rutas, controladores y repositorios del ejemplo del profesor.

## Funcionalidades implementadas

| Apartado | Comportamiento |
| --- | --- |
| **6.1 Calificar una sesión** | El estudiante puede calificar una sesión propia con estado `realizada`, cierre finalizado y asistencia registrada de ambas personas. Envía un puntaje general, tres puntajes por aspecto y un comentario opcional. |
| **6.2 Reseñas públicas del tutor** | La API devuelve la ficha de un tutor activo, su promedio general, el total de valoraciones, la distribución por estrellas y los promedios de claridad, puntualidad y dominio. Cada reseña incluye el nombre del autor, el curso y la fecha de la valoración. El filtro por estrellas solo afecta al listado. |
| **6.3 Mis calificaciones** | El estudiante consulta sus valoraciones de la más reciente a la más antigua, puede filtrar por código de curso y puede editar o eliminar las propias dentro del plazo. |
| **6.4 Ranking por curso** | El estudiante selecciona un curso y puede filtrar por carrera. Se incluyen tutores con cuenta y perfil activos que ofrecen ese curso y tienen cinco o más valoraciones persistidas. Se ordenan por promedio general descendente y, en caso de empate, por nombre. |

## Reglas de negocio y persistencia

- El puntaje general y los aspectos `claridad`, `puntualidad` y `dominio` son enteros del 1 al 5. El comentario es opcional y admite hasta 500 caracteres.
- La API obtiene al autor del JWT y obtiene al tutor y el curso de la sesión guardada en PostgreSQL.
- El plazo para registrar, editar o eliminar una valoración es de siete días desde la fecha y hora del cierre (`cerradoEn`). La API devuelve el vencimiento en `editableHasta` con formato ISO 8601. Editar la valoración conserva ese vencimiento.
- La tabla `valoraciones` tiene una restricción única en `sesionCodigo`. Si llegan dos solicitudes válidas al mismo tiempo, se registra una sola. Las modificaciones comprueban el autor y el plazo dentro de una transacción.
- Las reseñas y el ranking se calculan con las valoraciones persistidas. En el ranking, el curso determina qué tutores son elegibles. El promedio y el mínimo de cinco valoraciones abarcan todos los cursos de cada tutor. Las estadísticas semilla del perfil se conservan en sus campos existentes.

## Contrato de la API

Todas las rutas usan el prefijo `/api/valoraciones`. Las rutas de estudiante requieren el encabezado `Authorization: Bearer <token>`. El JWT se verifica con HS256 y el `JWT_SECRET` del backend. Debe contener el ID del usuario en `sub` y un vencimiento vigente en `exp`. El middleware comprueba en PostgreSQL que la cuenta existe, está activa y tiene el rol `estudiante`.

| Método y ruta | Acceso | Respuesta en caso de éxito |
| --- | --- | --- |
| `POST /api/valoraciones` | Estudiante | `201` con la valoración creada. |
| `GET /api/valoraciones/mis-calificaciones?curso=MA101` | Estudiante | `200` con el listado personal. El código de curso es opcional. |
| `PATCH /api/valoraciones/:id` | Estudiante | `200` con la valoración actualizada. |
| `DELETE /api/valoraciones/:id` | Estudiante | `204` sin cuerpo. |
| `GET /api/valoraciones/tutores/:tutorId/resenas?puntaje=5` | Público | `200` con la ficha, las estadísticas y las reseñas. El puntaje del filtro es opcional. |
| `GET /api/valoraciones/ranking?curso=MA101&carrera=Ingeniería%20de%20Sistemas` | Estudiante | `200` con la posición, la ficha y las estadísticas de cada tutor. El curso es obligatorio. La carrera es opcional y compara el nombre registrado en el perfil. |

Este cuerpo registra una valoración con los tres puntajes por aspecto.

```json
{
  "sesionCodigo": "TU-2026-0184",
  "puntaje": 5,
  "aspectos": {
    "claridad": 5,
    "puntualidad": 4,
    "dominio": 5
  },
  "comentario": "Excelente explicación."
}
```

Para editar, `PATCH` acepta uno o más campos entre `puntaje`, `aspectos` y `comentario`. Cuando se envía `aspectos`, se requieren los tres puntajes. Un comentario vacío borra el texto anterior.

| Código | Motivo habitual |
| --- | --- |
| `400` | Datos, parámetros o filtros inválidos. |
| `401` | Token ausente, inválido o vencido, o cuenta inexistente. |
| `403` | Cuenta inactiva o sin el rol de estudiante. |
| `404` | Sesión o valoración inexistente o ajena, o tutor sin ficha pública activa. |
| `409` | La sesión ya tiene una valoración, el cierre no permite calificar o el plazo venció. |
| `503` | Falta configurar `JWT_SECRET` para verificar el token. |

## Archivos agregados y modificados

| Archivo | Cambio |
| --- | --- |
| [`app.js`](../app.js) | Monta las rutas de HU-6 y mantiene las rutas de verificación de estado. |
| [`valoraciones.routes.js`](../src/routes/valoraciones.routes.js) | Define las seis rutas de la API y aplica el middleware de estudiante donde corresponde. |
| [`valoraciones.controller.js`](../src/controllers/valoraciones.controller.js) | Recibe las solicitudes, llama al servicio y envía los códigos y cuerpos HTTP. Reenvía errores al manejador global. |
| [`valoraciones.service.js`](../src/services/valoraciones.service.js) | Valida las entradas, comprueba la titularidad y el plazo, gestiona las transacciones y construye las estadísticas y el ranking. |
| [`valoraciones.repository.js`](../src/repositories/valoraciones.repository.js) | Reutiliza `RepositoryBase` y consulta valoraciones, sesiones, usuarios, perfiles y cursos. Agrupa los puntajes por tutor en PostgreSQL para el ranking. |
| [`RepositoryBase.js`](../src/repositories/RepositoryBase.js) | Admite opciones en `create` para pasar una transacción. Los usos existentes pueden seguir llamándolo con un solo argumento. |
| [`estudianteAutenticado.js`](../src/middlewares/estudianteAutenticado.js) | Verifica el JWT y comprueba la identidad, el estado y el rol del usuario. |
| [`errorHttp.js`](../src/utils/errorHttp.js) | Crea errores con código HTTP para el manejador de errores existente. |
| [`Sesion.js`](../src/models/Sesion.js) | Define la tabla `sesiones` con código, tutor, estudiante, curso y estado. |
| [`CierreSesion.js`](../src/models/CierreSesion.js) | Define la tabla `cierres_sesion` con la asistencia, el estado final y la fecha del cierre. |
| [`Valoracion.js`](../src/models/Valoracion.js) | Define la tabla `valoraciones` con sesión única, autor, puntajes, comentario, vencimiento y marcas de tiempo. |
| [`relaciones.js`](../src/models/relaciones.js) | Registra y vincula los modelos de sesión, cierre y valoración con el modelo de usuario existente. |
| [`valoraciones.test.js`](../src/tests/valoraciones.test.js) | Agrega las pruebas de integración por HTTP contra PostgreSQL. |
| [`pruebas.http`](../src/tests/pruebas.http) | Incluye ejemplos para REST Client en Visual Studio Code. |
| [`package.json`](../package.json) | Agrega el comando `npm run test:hu6`. |
| [`README.md`](../README.md) | Describe la configuración local, las rutas de HU-6 y cómo ejecutar las pruebas. |

## Pruebas realizadas

**Resultado en el backend.** Pasaron 6 pruebas de integración contra una base PostgreSQL de prueba. La suite cubre las rutas de estado, los permisos y tokens, los cierres válidos, el alta concurrente, el plazo, el listado personal, la edición y eliminación, las reseñas y el ranking. La suite genera sus registros y los elimina al terminar.

**Resultado en el frontend.** Pasaron las 56 pruebas automatizadas existentes en `PROYECTO`.

Para repetir las pruebas del backend, instala las dependencias con `npm ci`, configura las variables `DB_*` para una base PostgreSQL de prueba y ejecuta el siguiente comando.

```bash
npm run test:hu6
```

## Integración con las demás historias

La entrega corresponde al backend. Para enviar una valoración desde el frontend se necesita un JWT emitido por HU-1 y una sesión y su cierre persistidos por HU-4/HU-5. Los nuevos modelos guardan los campos que HU-6 consulta para verificar esos datos. Para probar manualmente con REST Client, configura el token de un estudiante en `HU6_TOKEN` y ajusta los identificadores de sesión, tutor y valoración a los registros de tu base de datos. [Ejemplos HTTP](../src/tests/pruebas.http)
