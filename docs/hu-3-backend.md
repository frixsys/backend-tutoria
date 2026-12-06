# 📋 Planificación Técnica Backend: HU-3 — Directorio de Tutores

**Dependencias clave:** Modelos compartidos [`Usuario.js`](../src/models/Usuario.js), [`PerfilTutor.js`](../src/models/PerfilTutor.js), [`CursoTutor.js`](../src/models/CursoTutor.js), [`BloqueDisponibilidad.js`](../src/models/BloqueDisponibilidad.js), [`Sesion.js`](../src/models/Sesion.js), clase base [`RepositoryBase.js`](../src/repositories/RepositoryBase.js), migraciones semilla en [`src/data/migrate-all.js`](../src/data/migrate-all.js) y contraparte frontend [`Directorio.jsx`](../../PROYECTO/src/pages/Directorio.jsx) / [`DetalleTutor.jsx`](../../PROYECTO/src/pages/DetalleTutor.jsx).

---

## 1. Alcance y Objetivos de la HU-3 en Backend

Esta historia expone los **servicios web REST de solo lectura** que permiten al **Visitante** (no autenticado) y al **Estudiante** buscar, filtrar, ordenar, paginar y consultar la disponibilidad real de los tutores almacenados en **PostgreSQL**, reemplazando la lectura estática de `tutores.json` de la Entrega 1.

**Requerimientos principales a programar en servidor:**
- [ ] **Listado paginado de tutores activos:** Devolver únicamente tutores con `Usuario.estado === 'activo'`, `'tutor'` en `Usuario.rol` y `PerfilTutor.activo === true`, excluyendo cuentas bloqueadas o suspendidas (coordinado con HU-7).
- [ ] **Paginación y total de coincidencias:** Soportar parámetros `page` (por defecto `1`) y `limit` (por defecto `8`, igual a `POR_PAGINA` en `Directorio.jsx`), devolviendo `total`, `page`, `limit` y `totalPaginas` para alimentar el resumen («Mostrando 1 a 8 de 24 tutores») y `Paginacion.jsx`.
- [ ] **Búsqueda y filtros combinados en servidor:**
  - `busqueda`: coincidencia insensible a mayúsculas y tildes sobre nombres, apellidos, carrera, código y nombre de curso.
  - `curso`: coincidencia por código o nombre en `cursos_tutor`.
  - `carrera`: coincidencia exacta por carrera en `usuarios`.
  - `modalidad`: `presencial`, `remota` o `ambas` (si el filtro es `presencial` o `remota`, incluir también tutores con modalidad `ambas`).
  - `dia`: tutores con al menos un `BloqueDisponibilidad` `recurrente` en estado `libre` para ese día (`lunes` a `sabado`).
- [ ] **Catálogo de opciones disponibles:** Exponer o devolver los valores únicos activos (`carreras`, `cursos`, `modalidades`, `dias`) para poblar dinámicamente `FiltrosSidebar.jsx`.
- [ ] **Ordenamiento en servidor:** Soportar `orden`:
  - `promedio` (descendente, mayor calificación primero; es el orden inicial del directorio).
  - `nombre` (ascendente alfabético en español).
  - `cursos` (descendente según cantidad de cursos ofrecidos).
  - `disponibilidad` (disponibilidad recurrente libre más próxima respecto a la fecha/hora actual en `America/Lima`).
- [ ] **Vista de Detalle del Tutor (`/api/tutores/:id`):** Devolver ficha pública segura (sin `passwordHash`, `correo` ni `celular` privados, salvo política acordada), perfil, biografía, sede, modalidad y lista de cursos con nivel y experiencia.
- [ ] **Grilla de disponibilidad semanal por rango (`/api/tutores/:id/disponibilidad`):** Calcular los bloques de la semana solicitada (`semana=0`, `1`, `-1`... o `desde`/`hasta` en `YYYY-MM-DD`) cruzando:
  1. Bloques `recurrente` en `bloques_disponibilidad`.
  2. Excepciones puntuales (`tipo: 'excepcion'`) que bloquean fechas/horas específicas.
  3. Sesiones ya registradas en `sesiones` (`programada`, `pendiente`, `horario-propuesto`) que ocupan el horario.
  4. Indicador booleano `tieneBloquesLibres` para activar en el frontend la vista de excepción («No hay bloques libres esta semana») y la navegación a la semana siguiente.

---

## 2. Arquitectura y Motores Utilizados

- **Lenguaje y Runtime:** JavaScript (ES Modules, `"type": "module"`) ejecutado sobre **Node.js**.
- **Framework Web:** **Express `^4.21.2`** bajo estilo **API REST** (respuestas JSON y códigos HTTP estándar).
- **Motor de Base de Datos:** **PostgreSQL** (`pg ^8.13.3`) con soporte de `ARRAY` (roles), `ENUM` (modalidad, días, estados) y consultas parametrizadas seguras contra inyección SQL.
- **ORM y Capa de Datos:** **Sequelize `^6.37.5`** mediante el **Patrón Repository** heredando de [`RepositoryBase.js`](../src/repositories/RepositoryBase.js).
- **Arquitectura Interna (4 Capas):**
  `Router (/api/tutores)` → `Controlador delgado (sin ORM)` → `Servicio (validación de filtros, orden y cálculo semanal)` → `Repositorio + Modelos Sequelize` → `PostgreSQL`.

---

## 3. Contrato de la API REST (Endpoints de HU-3)

Todos los endpoints de consulta del directorio son **públicos** (accesibles por Visitante y Estudiante) y se montan bajo el prefijo `/api/tutores` en [`app.js`](../app.js).

| Método y ruta | Acceso | Respuesta en caso de éxito |
| --- | --- | --- |
| `GET /api/tutores` | Público | `200` con `{ items, paginacion: { total, page, limit, totalPaginas }, opciones }`. |
| `GET /api/tutores/:id` | Público | `200` con la ficha pública del tutor y sus cursos. |
| `GET /api/tutores/:id/disponibilidad?semana=0` | Público | `200` con `{ rango, desde, hasta, tieneBloquesLibres, dias, bloques }`. |

### 3.1 Parámetros de consulta admitidos en `GET /api/tutores`

| Parámetro | Tipo / Valores válidos | Comportamiento |
| --- | --- | --- |
| `busqueda` | `string` (máx. 100 chars) | Filtra por nombre completo, carrera, código o nombre de curso (normalizado sin tildes). |
| `curso` | `string` (ej. `MA101`) | Filtra tutores que dictan el curso indicado. |
| `carrera` | `string` | Filtra por carrera exacta del tutor. |
| `modalidad` | `presencial \| remota \| ambas` | Incluye coincidencia exacta y `ambas` cuando se pide `presencial` o `remota`. |
| `dia` | `lunes \| martes \| miercoles \| jueves \| viernes \| sabado` | Tutores con bloque recurrente `libre` ese día. |
| `orden` | `promedio \| nombre \| cursos \| disponibilidad` | Ordenamiento de resultados (por defecto `promedio`). |
| `page` | entero `>= 1` | Página solicitada (por defecto `1`). |
| `limit` | entero `1..50` | Resultados por página (por defecto `8`). |

### 3.2 Códigos HTTP de respuesta

| Código | Motivo |
| --- | --- |
| `200` | Consulta exitosa (incluso si `items` viene vacío `[]`, para activar `EstadoVacio.jsx` en el front). |
| `400` | Parámetros de filtro, orden, paginación o semana con formato inválido (`errorHttp(400, ...)`). |
| `404` | El `tutorId` solicitado en `GET /api/tutores/:id` o `/disponibilidad` no existe, no tiene rol `tutor` o está inactivo/suspendido. |
| `500` | Error inesperado de conexión o consulta en PostgreSQL capturado por `errorHandler`. |

---

## 4. Inventario de Módulos Backend a Implementar

El desarrollo en `backend-tutoria/` se modulariza siguiendo la misma convención de HU-6:

### A. Enrutamiento y Controlador
1. `src/routes/tutores.routes.js` *(o compartido con HU-2 manteniendo rutas públicas de lectura separadas de las rutas privadas de edición)*: Define `GET /`, `GET /:id` y `GET /:id/disponibilidad`.
2. `src/controllers/directorio.controller.js`: Extrae `req.query` y `req.params`, invoca al servicio y devuelve JSON con código `200`, delegando errores vía `next(error)`.

### B. Servicio y Repositorio
3. `src/services/directorio.service.js`:
   - Valida tipos y valores permitidos de filtros, `orden`, `page`, `limit` y `semana`.
   - Calcula la fecha/hora de próxima disponibilidad en zona horaria `America/Lima`.
   - Construye la grilla semanal (`Lun` a `Sáb`) combinando `BloqueDisponibilidad` recurrentes, excepciones y sesiones ocupadas.
4. `src/repositories/directorio.repository.js`:
   - Extiende `RepositoryBase` sobre `PerfilTutor` / `Usuario`.
   - Consulta PostgreSQL con `include` hacia `Usuario`, `CursoTutor` y `BloqueDisponibilidad`, proyectando solo atributos públicos (excluyendo `passwordHash` y datos privados).
   - Consulta las sesiones activas de un tutor en un rango de fechas para marcar bloques `ocupado`.

### C. Montaje y Pruebas
5. [`app.js`](../app.js): Descomentar y montar `app.use('/api/tutores', tutoresRoutes);`.
6. `src/tests/directorio.test.js` y ampliación de [`src/tests/pruebas.http`](../src/tests/pruebas.http): Pruebas de integración HTTP contra PostgreSQL cubriendo filtros combinados, paginación, exclusión de tutores inactivos/suspendidos, ordenamientos, semana sin bloques libres y códigos `400`/`404`.
7. `package.json`: Agregar script `"test:hu3": "node --test src/tests/directorio.test.js"`.

---

## 5. Plan de Acción y Cumplimiento por Fases

### Fase 1: Verificación de Semilla y Repositorio Base (`PostgreSQL` + `Sequelize`)
- [ ] Ejecutar `npm run migrate` y validar en PostgreSQL los 24 tutores activos, sus cursos en `cursos_tutor` y sus bloques en `bloques_disponibilidad`.
- [ ] Implementar `directorio.repository.js` heredando de `RepositoryBase`, asegurando proyección explícita sin `passwordHash` y filtro obligatorio `Usuario.estado = 'activo'` + `PerfilTutor.activo = true`.

### Fase 2: Lógica de Negocio, Filtros y Agenda Semanal (`Service`)
- [ ] Implementar validación estricta de query params (`modalidad`, `dia`, `orden`, `page`, `limit`, `semana`).
- [ ] Implementar búsqueda insensible a tildes (`unaccent` en PostgreSQL o normalización controlada) sobre nombre, carrera y cursos.
- [ ] Implementar cálculo de `proximaDisponibilidad` y generación de grilla semanal combinando `recurrente` + `excepcion` + `sesiones` en `America/Lima` (UTC−05:00).

### Fase 3: Exposición REST y Manejo de Errores (`Controller` + `Routes`)
- [ ] Implementar `directorio.controller.js` y `tutores.routes.js` sin acceso directo a modelos en el controlador.
- [ ] Verificar integración con [`errorHandler.js`](../src/middlewares/errorHandler.js) y [`errorHttp.js`](../src/utils/errorHttp.js) para errores `400` y `404`.
- [ ] Montar `/api/tutores` en [`app.js`](../app.js).

### Fase 4: Pruebas Automatizadas e Integración con Frontend (`PROYECTO/`)
- [ ] Escribir y aprobar `src/tests/directorio.test.js` (`npm run test:hu3`) y casos en `src/tests/pruebas.http`.
- [ ] Crear `PROYECTO/src/services/tutoresService.js` y adaptar [`useTutores.js`](../../PROYECTO/src/hooks/useTutores.js), [`Directorio.jsx`](../../PROYECTO/src/pages/Directorio.jsx) y [`DetalleTutor.jsx`](../../PROYECTO/src/pages/DetalleTutor.jsx) para consumir `/api/tutores` manteniendo estados de carga (`EsqueletoCarga.jsx`), filtros activos y estado vacío (`EstadoVacio.jsx`).

---

## 6. Detalles Adicionales a Tener en Cuenta durante la Implementación

1. **Coordinación de ruta `/api/tutores` con HU-2:** Tanto HU-2 (gestión de perfil/cursos/disponibilidad del tutor) como HU-3 (directorio y ficha pública) comparten el recurso `/api/tutores`. Las rutas privadas (`/mi-perfil`, `/cursos`, `/disponibilidad`) deben declararse **antes** de la ruta dinámica pública `GET /:id` en Express para evitar colisiones de enrutamiento.
2. **Consistencia del promedio con HU-6:** Si `PerfilTutor.promedio` y `PerfilTutor.totalResenas` no se actualizan automáticamente al registrar valoraciones en HU-6, el ordenamiento `orden=promedio` del directorio podría diferir del promedio real mostrado en `FichaTutorReseñas`. Conviene definir con el responsable de HU-6 si `PerfilTutor` se sincroniza en cada valoración o si el directorio consulta el agregado en vivo desde `valoraciones`.
3. **Caso límite de semana sin bloques libres:** En lugar de filtrar solo los días que tienen disponibilidad, `GET /api/tutores/:id/disponibilidad` debe indicar explícitamente `tieneBloquesLibres: false` cuando todas las celdas de la semana estén bloqueadas por excepciones o sesiones ocupadas, conservando el flujo visual implementado en Entrega 1.
4. **Rendimiento en PostgreSQL:** Si `GET /api/tutores` filtra y ordena directamente en SQL con `LIMIT`/`OFFSET` o en servicio sobre el conjunto activo, evitar consultas N+1 usando `include` con `separate: true` en Sequelize para `cursos` y `disponibilidad`.
