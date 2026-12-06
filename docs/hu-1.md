
# HU-1 — Cuenta y acceso

## 1. Alcance y objetivos

Esta historia de usuario tiene como objetivo implementar la gestión de cuentas y el control de acceso de los usuarios de la plataforma Tutorías entre Pares de la Universidad de Lima.

En la primera entrega, la autenticación se realizaba mediante datos simulados y almacenamiento local en el navegador. En la entrega final, se incorporaron servicios web REST y una base de datos PostgreSQL para gestionar la información de los usuarios.

### Funcionalidades desarrolladas

- Registro de estudiantes con nombres, apellidos, correo institucional, contraseña, carrera y ciclo.
- Registro de coordinadores mediante invitaciones.
- Validación de datos en el frontend y backend.
- Inicio y cierre de sesión.
- Autenticación mediante tokens JWT.
- Redirección según el rol del usuario.
- Protección de rutas privadas.
- Vista de acceso denegado.
- Consulta y edición de datos personales.
- Gestión de fotografía de perfil y datos de contacto.
- Cambio de contraseña.
- Recuperación de contraseña.
- Persistencia de los datos en PostgreSQL.

## 2. Actores involucrados

| Actor | Funcionalidad |
| --- | --- |
| Visitante | Registro de estudiante, inicio de sesión y recuperación de contraseña. |
| Estudiante | Gestión de su cuenta y acceso a las funcionalidades correspondientes a su rol. |
| Tutor | Gestión de su cuenta y cambio entre el rol de estudiante y tutor, cuando ambos roles están habilitados. |
| Coordinador | Registro mediante invitación, inicio de sesión y gestión de su propia cuenta. |

La activación y desactivación del rol tutor corresponde a HU-2. Las funcionalidades de supervisión y administración de otros usuarios corresponden a HU-7.

## 3. Tecnologías utilizadas

### Frontend

- React.
- Vite.
- React Router DOM.
- JavaScript.
- CSS.
- Hooks useState y useEffect.
- Context API.
- Fetch API para el consumo de servicios REST.

### Backend

- Node.js.
- Express.
- Sequelize.
- PostgreSQL.
- bcrypt para el almacenamiento seguro de contraseñas mediante hash.
- JSON Web Token (JWT) para la autenticación.
- Módulo crypto de Node.js para generar tokens de recuperación e invitación.

### Herramientas de desarrollo y pruebas

- Visual Studio Code.
- REST Client.
- pgAdmin 4.
- Git y GitHub.
- Herramientas de desarrollo del navegador.

## 4. Arquitectura de la solución

Se utilizó una arquitectura organizada por capas, manteniendo la estructura compartida del proyecto.

Flujo de comunicación:

Frontend React
    |
    v
API REST - Express
    |
    v
Rutas
    |
    v
Controladores
    |
    v
Servicios
    |
    v
Repositorios
    |
    v
Modelos Sequelize
    |
    v
PostgreSQL

### Responsabilidades de cada capa

- Rutas: definen los endpoints disponibles.
- Controladores: reciben las solicitudes HTTP y devuelven las respuestas correspondientes.
- Servicios: contienen la lógica de negocio y las validaciones.
- Repositorios: gestionan las operaciones de acceso a datos.
- Modelos: representan las entidades de la base de datos.
- Middleware: verifica la autenticación y los permisos del usuario.

Los componentes del frontend no acceden directamente a la base de datos. La comunicación se realiza mediante servicios REST.

## 5. Estructura del frontend

### Páginas

| Archivo | Responsabilidad |
| --- | --- |
| Login.jsx | Inicio de sesión. |
| Registro.jsx | Registro de estudiantes. |
| MiCuenta.jsx | Consulta y edición de datos personales y cambio de contraseña. |
| RecuperarContrasena.jsx | Solicitud de recuperación de contraseña. |
| RestablecerContrasena.jsx | Registro de una nueva contraseña mediante un token. |
| RegistroCoordinador.jsx | Registro del coordinador mediante invitación. |

### Contextos y componentes

| Archivo | Responsabilidad |
| --- | --- |
| AutenticacionProvider.jsx | Gestiona el usuario autenticado, el rol activo y la sesión. |
| AutenticacionContext.jsx | Comparte el contexto de autenticación. |
| useAutenticacion.js | Permite acceder al contexto de autenticación. |
| RutaPrivada.jsx | Restringe el acceso a rutas según la autenticación y el rol. |
| Header.jsx | Muestra la identidad del usuario, cambio de rol, acceso a Mi cuenta y cierre de sesión. |
| App.jsx | Integra las rutas públicas y privadas. |

### Servicios, validaciones y estilos

| Archivo | Responsabilidad |
| --- | --- |
| services/api.js | Gestiona la comunicación HTTP con el backend. |
| services/autenticacionService.js | Consume los endpoints de autenticación y gestión de cuenta. |
| utils/autenticacion.js | Contiene las validaciones y la redirección según el rol. |
| styles/cuenta.css | Contiene los estilos de las interfaces de cuenta y acceso. |

## 6. Estructura del backend

### Modelos

- src/models/Usuario.js
- src/models/RecuperacionContrasena.js
- src/models/InvitacionCoordinador.js
- src/models/relaciones.js

### Repositorios

- src/repositories/usuarios.repository.js
- src/repositories/recuperacion.repository.js
- src/repositories/invitaciones.repository.js

### Servicios

- src/services/autenticacion.service.js
- src/services/usuarios.service.js
- src/services/recuperacion.service.js
- src/services/invitaciones.service.js

### Controladores

- src/controllers/autenticacion.controller.js
- src/controllers/usuarios.controller.js

### Rutas

- src/routes/autenticacion.routes.js
- src/routes/usuarios.routes.js

### Middleware y validaciones

- src/middlewares/usuarioAutenticado.js
- src/utils/validacionesUsuario.js

### Scripts y pruebas

- src/scripts/generarInvitacion.js
- src/tests/pruebasHU1.http

## 7. Modelo de datos

### Tabla usuarios

Se reutilizó el modelo Usuario compartido por el grupo.

| Campo | Tipo | Descripción |
| --- | --- | --- |
| id | STRING(50) | Identificador único del usuario. |
| nombres | STRING(100) | Nombres del usuario. |
| apellidos | STRING(100) | Apellidos del usuario. |
| correo | STRING(150) | Correo institucional único. |
| passwordHash | STRING(255) | Hash de la contraseña. |
| rol | ARRAY | Roles asignados al usuario. |
| carrera | STRING(120) | Carrera del estudiante. |
| ciclo | INTEGER | Ciclo académico. |
| fotoUrl | STRING(255) | Dirección URL de la fotografía. |
| celular | STRING(20) | Número de contacto. |
| estado | ENUM | Activo, bloqueado o suspendido. |
| createdAt | DATE | Fecha de creación. |
| updatedAt | DATE | Fecha de actualización. |

### Tabla recuperaciones_contrasena

Almacena las solicitudes de recuperación de contraseña.

| Campo | Tipo | Descripción |
| --- | --- | --- |
| id | STRING(50) | Identificador de la solicitud. |
| usuarioId | STRING(50) | Identificador del usuario asociado. |
| tokenHash | STRING(64) | Hash del token de recuperación. |
| expiraEn | DATE | Fecha y hora de expiración. |
| utilizado | BOOLEAN | Indica si el token fue utilizado. |
| createdAt | DATE | Fecha de creación. |
| updatedAt | DATE | Fecha de actualización. |

Se estableció una relación de uno a muchos entre Usuario y RecuperacionContrasena.

Un usuario puede tener varias solicitudes de recuperación, mientras que cada solicitud corresponde a un único usuario.

### Tabla invitaciones_coordinador

Almacena las invitaciones utilizadas para registrar coordinadores.

| Campo | Tipo | Descripción |
| --- | --- | --- |
| id | STRING(50) | Identificador de la invitación. |
| correo | STRING(150) | Correo institucional autorizado. |
| tokenHash | STRING(64) | Hash del token de invitación. |
| expiraEn | DATE | Fecha y hora de expiración. |
| utilizado | BOOLEAN | Indica si la invitación fue consumida. |
| createdAt | DATE | Fecha de creación. |
| updatedAt | DATE | Fecha de actualización. |

La invitación se genera antes de la creación de la cuenta del coordinador.

## 8. Servicios web REST

### Endpoints de autenticación

| Método | Endpoint | Acceso | Descripción |
| --- | --- | --- | --- |
| POST | /api/auth/registro | Público | Registra un estudiante. |
| POST | /api/auth/login | Público | Valida credenciales y genera un JWT. |
| GET | /api/auth/me | Autenticado | Consulta la identidad del usuario. |
| POST | /api/auth/logout | Autenticado | Solicita el cierre de sesión. |
| POST | /api/auth/recuperar | Público | Genera una solicitud de recuperación. |
| POST | /api/auth/restablecer | Público | Restablece la contraseña mediante token. |
| POST | /api/auth/registro-coordinador | Invitación válida | Registra un coordinador. |

### Endpoints de gestión de cuenta

| Método | Endpoint | Acceso | Descripción |
| --- | --- | --- | --- |
| GET | /api/usuarios/me | Autenticado | Consulta los datos de la cuenta. |
| PATCH | /api/usuarios/me | Autenticado | Actualiza los datos personales. |
| PATCH | /api/usuarios/me/contrasena | Autenticado | Cambia la contraseña. |

### Códigos de respuesta HTTP

| Código | Significado |
| --- | --- |
| 200 | Operación realizada correctamente. |
| 201 | Recurso creado correctamente. |
| 400 | Datos inválidos o incumplimiento de validaciones. |
| 401 | Credenciales incorrectas o autenticación inválida. |
| 403 | Acceso no permitido. |
| 409 | Correo electrónico previamente registrado. |
| 500 | Error interno del servidor. |

## 9. Funcionamiento de las funcionalidades

### 9.1. Registro de estudiante

El estudiante completa el formulario de registro con sus datos personales y académicos.

El backend valida la información ingresada, comprueba que el correo no se encuentre registrado y genera el hash de la contraseña mediante bcrypt.

Posteriormente, se crea el usuario en PostgreSQL con el rol estudiante y estado activo.

### 9.2. Inicio de sesión

El usuario introduce su correo institucional y contraseña.

El backend busca el usuario registrado, compara la contraseña ingresada con el hash almacenado y comprueba el estado de la cuenta.

Si las credenciales son correctas, genera un token JWT y devuelve los datos del usuario sin incluir el hash de la contraseña.

El frontend almacena el token y establece la identidad del usuario mediante AutenticacionProvider.

### 9.3. Conservación de la sesión

Cuando el usuario selecciona Recordarme, el token se almacena en localStorage. En caso contrario, se utiliza sessionStorage.

Al recargar la página, el frontend consulta el endpoint /api/auth/me para comprobar la identidad autenticada.

Los datos de los usuarios y las contraseñas ya no se gestionan mediante registros simulados del navegador.

### 9.4. Protección de rutas

RutaPrivada comprueba si existe un usuario autenticado antes de permitir el acceso a las vistas protegidas.

Si el usuario no está autenticado, se redirige al login. Si su rol no corresponde a la ruta solicitada, se muestra la vista de acceso denegado.

En el backend, el middleware usuarioAutenticado valida el JWT, consulta al usuario registrado y comprueba que su cuenta se encuentre activa.

También se dispone de una función requiereRol para restringir endpoints según los roles autorizados.

### 9.5. Cierre de sesión

El frontend solicita el cierre de sesión al backend y elimina el token y el rol activo del almacenamiento del navegador.

Posteriormente, el usuario es redirigido al login.

### 9.6. Gestión de cuenta

La pantalla Mi cuenta consulta los datos del usuario autenticado mediante el API.

Permite modificar nombres, apellidos, carrera, ciclo, celular y fotografía de perfil, según corresponda al tipo de usuario.

El correo institucional se mantiene como dato no editable.

La fotografía se gestiona mediante una URL, debido a que la carga de archivos está fuera del alcance del proyecto.

Los cambios se envían mediante PATCH y se almacenan en PostgreSQL.

### 9.7. Cambio de contraseña

El usuario introduce su contraseña actual, una nueva contraseña y su confirmación.

El backend verifica la contraseña actual y valida la nueva contraseña.

Si los datos son correctos, genera un nuevo hash mediante bcrypt y actualiza el registro del usuario.

### 9.8. Recuperación de contraseña

El usuario solicita la recuperación mediante su correo institucional.

El backend genera un token aleatorio, almacena su hash en PostgreSQL y establece una vigencia de 15 minutos.

Durante las pruebas locales, el enlace de recuperación se muestra en la terminal del backend, simulando su entrega al usuario.

El usuario abre el enlace e introduce una nueva contraseña.

El backend comprueba la validez del token, su fecha de expiración y si fue utilizado anteriormente.

La contraseña se actualiza mediante una transacción y los tokens de recuperación pendientes del usuario se invalidan.

### 9.9. Registro de coordinador por invitación

La creación de cuentas de coordinador requiere una invitación previamente generada.

El script generarInvitacion.js permite generar un token asociado a un correo institucional autorizado, con una vigencia de 24 horas.

El coordinador accede al formulario mediante el enlace generado y completa sus datos.

El backend verifica la invitación y crea la cuenta con el rol coordinador.

La creación del usuario y la invalidación de la invitación se ejecutan mediante una transacción.

El usuario no puede asignarse directamente el rol coordinador desde el formulario de registro de estudiantes.

## 10. Validaciones implementadas

### Registro

- Campos obligatorios.
- Validación del correo institucional.
- Correo de estudiante con dominio @aloe.ulima.edu.pe.
- Correo de coordinador con dominio @ulima.edu.pe.
- Validación de longitud de nombres y apellidos.
- Ciclo académico entre 1 y 12.
- Contraseña de al menos 8 caracteres y máximo 72 bytes.
- Confirmación de contraseña.
- Verificación de correos duplicados.
- Validación del token para el registro del coordinador.

### Inicio de sesión

- Validación de correo y contraseña.
- Verificación de credenciales.
- Comprobación del estado de la cuenta.

### Edición de cuenta

- Validación de campos modificables.
- Validación del número de celular.
- Validación de la URL de fotografía.
- Restricción de cambios no autorizados en el rol.

### Recuperación e invitaciones

- Validación del formato del token.
- Comprobación de la fecha de expiración.
- Verificación de uso previo.
- Validación de la nueva contraseña.
- Asociación de la invitación al correo autorizado.

## 11. Seguridad

Se incorporaron las siguientes medidas:

- Almacenamiento de contraseñas mediante hash bcrypt.
- Generación y validación de tokens JWT.
- Validación de autenticación en el backend.
- Verificación de roles y estado de la cuenta.
- Exclusión de passwordHash de las respuestas del API.
- Validación de datos tanto en el frontend como en el backend.
- Tokens temporales de recuperación e invitación.
- Almacenamiento del hash de los tokens de recuperación e invitación.
- Invalidación de tokens después de su utilización.
- Uso de transacciones para operaciones de recuperación e invitación.
- Uso de variables de entorno para las credenciales y configuraciones sensibles.
- Exclusión del archivo .env del repositorio.

## 12. Configuración y ejecución local

### Backend

Instalar las dependencias:

```powershell
npm.cmd ci
```

Configurar el archivo .env con las variables de conexión a PostgreSQL, JWT_SECRET y el puerto del servidor.

Para las pruebas locales de recuperación:

```env
SIMULAR_CORREO=true
NODE_ENV=development
```

Ejecutar el backend:

```powershell
npm.cmd run dev
```

Dirección local:

http://localhost:3001

Verificación del API:

http://localhost:3001/api/health

### Frontend

Instalar las dependencias:

```powershell
npm.cmd ci
```

Configurar el archivo .env:

```env
VITE_API_URL=http://localhost:3001/api
```

Ejecutar el frontend:

```powershell
npm.cmd run dev
```

Dirección local habitual:

http://localhost:5173

### Generación de invitación

Desde el directorio del backend:

```powershell
node src/scripts/generarInvitacion.js coordinador.prueba@ulima.edu.pe
```

El comando genera un enlace temporal de registro.

Los tokens generados y las credenciales reales no deben incluirse en el repositorio.

## 13. Pruebas del backend

Las pruebas de los servicios web se encuentran en:

src/tests/pruebasHU1.http

Se utilizó REST Client para ejecutar solicitudes HTTP y comprobar las respuestas del servidor.

| N.° | Caso de prueba | Resultado esperado |
| --- | --- | --- |
| 1 | Verificar estado del servidor | 200 OK |
| 2 | Registrar estudiante | 201 Created |
| 3 | Iniciar sesión | 200 OK |
| 4 | Consultar identidad autenticada | 200 OK |
| 5 | Consultar Mi cuenta | 200 OK |
| 6 | Actualizar datos personales | 200 OK |
| 7 | Cambiar contraseña | 200 OK |
| 8 | Iniciar sesión con nueva contraseña | 200 OK |
| 9 | Cerrar sesión | 200 OK |
| 10 | Registrar correo duplicado | 409 Conflict |
| 11 | Registrar correo no institucional | 400 Bad Request |
| 12 | Iniciar sesión con contraseña incorrecta | 401 Unauthorized |
| 13 | Consultar cuenta sin autenticación | 401 Unauthorized |
| 14 | Consultar cuenta con token inválido | 401 Unauthorized |
| 15 | Intentar modificar el rol sin autorización | 400 Bad Request |
| 16 | Solicitar recuperación de contraseña | 200 OK |
| 17 | Restablecer contraseña | 200 OK |
| 18 | Iniciar sesión con contraseña recuperada | 200 OK |
| 19 | Registrar coordinador por invitación | 201 Created |
| 20 | Iniciar sesión como coordinador | 200 OK |

### Casos adicionales

- Reutilización de un token de recuperación.
- Reutilización de una invitación de coordinador.
- Registro de coordinador sin token válido.
- Validación de tokens vencidos.
- Registro con contraseñas que no coinciden.

Los casos inválidos deben ser rechazados por el servidor.

## 14. Pruebas del frontend

Se definieron las siguientes comprobaciones funcionales:

- Registro de un estudiante desde la interfaz.
- Inicio de sesión.
- Conservación de la sesión al recargar.
- Acceso a rutas privadas.
- Visualización de acceso denegado.
- Consulta de datos personales.
- Modificación de los datos de la cuenta.
- Cambio de contraseña.
- Cierre de sesión.
- Recuperación de contraseña desde el navegador.
- Registro de coordinador mediante invitación.
- Inicio de sesión como coordinador.

Para verificar la compilación del frontend se ejecutó:

```powershell
npm.cmd run build
```

La compilación se realizó correctamente.

## 15. Verificación en PostgreSQL

Se utilizó pgAdmin para comprobar la persistencia de los usuarios registrados y las modificaciones realizadas.

### Consulta de usuarios

```sql
SELECT nombres, apellidos, correo, rol, estado
FROM public.usuarios;
```

### Consulta de datos personales

```sql
SELECT nombres, apellidos, correo, ciclo, celular
FROM public.usuarios;
```

### Consulta de recuperaciones

```sql
SELECT id, "usuarioId", "expiraEn", utilizado
FROM public.recuperaciones_contrasena;
```

### Consulta de invitaciones

```sql
SELECT correo, "expiraEn", utilizado
FROM public.invitaciones_coordinador;
```

Se comprobó el registro de un estudiante, la modificación de sus datos personales y el almacenamiento de una solicitud de recuperación consumida.

## 16. Integración con otras historias

HU-1 proporciona la identidad autenticada y los roles necesarios para las demás historias del sistema.

### HU-2

La activación del rol tutor debe actualizar la cuenta existente del estudiante, conservando su identificador.

### HU-3

El directorio permanece accesible para visitantes y usuarios autenticados.

### HU-4 y HU-5

Las operaciones relacionadas con sesiones deben utilizar la identidad del usuario autenticado.

### HU-6

Las valoraciones deben utilizar el identificador del estudiante autenticado y los permisos correspondientes.

### HU-7

Las funcionalidades de supervisión, cuando se integren, deben restringirse al rol coordinador.

## 17. Consideraciones y pendientes de integración

- La recuperación de contraseña utiliza una simulación de correo en el entorno local, debido al alcance establecido para el proyecto.
- La fotografía de perfil se gestiona mediante URL.
- Los tokens JWT tienen una vigencia de 24 horas.
- Los tokens de recuperación tienen una vigencia de 15 minutos.
- Las invitaciones de coordinadores tienen una vigencia de 24 horas.
- El cierre de sesión elimina el token del navegador, pero no realiza su revocación inmediata en el servidor.
- El coordinador es redirigido provisionalmente a Mi cuenta hasta integrar su vista principal, si corresponde.
- La activación efectiva del rol tutor debe coordinarse con HU-2.
- Las demás historias deben sustituir sus datos simulados por los servicios correspondientes.
- Se deben verificar las pruebas funcionales restantes durante la integración.
- El despliegue del frontend, backend y base de datos en la nube se realiza de manera grupal.

## 18. Declaración de uso de inteligencia artificial

Durante el desarrollo de HU-1 se utilizó ChatGPT como herramienta de apoyo para el diseño y la generación de código relacionado con la autenticación de usuarios, los servicios web REST, el acceso a datos mediante Sequelize y la integración del frontend con el backend.

También se utilizó para comprender el funcionamiento de JWT, bcrypt, middleware, transacciones y mecanismos de recuperación de contraseña y registro mediante invitaciones.

Asimismo, la herramienta sirvió de apoyo para identificar y corregir errores de sintaxis, configuración, conexión y compilación, además de elaborar casos de prueba y organizar la documentación técnica.

El código fue incorporado progresivamente al proyecto y se realizaron comprobaciones en el entorno local de desarrollo.

## 19. Conclusiones

La implementación de HU-1 permitió incorporar la gestión de cuentas y autenticación de usuarios mediante un API REST y PostgreSQL, reemplazando el mecanismo de autenticación simulada utilizado en la primera entrega.

Se mantuvo la arquitectura por capas del proyecto y se incorporaron mecanismos de validación, almacenamiento seguro de contraseñas y control de acceso.

Esta historia proporciona la base de identificación de usuarios y gestión de roles necesaria para la integración con las demás funcionalidades del sistema de tutorías entre pares.
