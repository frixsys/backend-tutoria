import ErrorNegocio from './errorNegocio.js';
import {
    ESTADOS,
    ESTADOS_VALIDOS,
    HORAS_LIMITE_CANCELACION,
    MENSAJE_MAX,
    aMinutos,
    bloqueVigente,
    buscarSolapamiento,
    diasEntre,
    enlaceParaSesion,
    esCodigoValido,
    esFechaValida,
    evaluarCancelacion,
    fechaLima,
    formatearFechaLarga,
    rolEn,
    sumarDias,
    sumarMinutos,
    validarBloque,
    validarMotivo,
    validarSolicitud,
    mensajeSolapamiento,
} from './reglasSesion.js';

const MAX_DIAS_OCUPADOS = 62;

/**
 * Servicio de la agenda de sesiones (HU-4). Contiene las reglas de negocio y no conoce
 * Express ni Sequelize: recibe un `repositorio` (repositories/sesiones.repository.js)
 * y un reloj, de modo que se puede probar con datos en memoria (src/tests).
 *
 * `usuario` es siempre quien hace la petición: { id, nombres, apellidos } (middlewares/autenticar.js).
 * Toda operación de escritura corre dentro de `repositorio.transaccion`, que serializa
 * los cambios de la agenda para que dos solicitudes simultáneas no ocupen el mismo bloque.
 *
 * @param {object} repositorio
 * @param {{ ahora?: () => Date }} [opciones]
 */
export function crearServicioSesiones(repositorio, { ahora = () => new Date() } = {}) {
    const repo = repositorio;

    // --- Utilidades internas -----------------------------------------------------

    const nombreCorto = (persona) =>
        `${persona.nombres.split(' ')[0]} ${persona.apellidos.split(' ')[0]}`;

    /** Evento de trazabilidad. `actor` es una persona o la palabra 'sistema'. */
    function evento(texto, actor, detalle = null) {
        return {
            fecha: ahora(),
            evento: texto,
            actor: actor === 'sistema' ? 'sistema' : nombreCorto(actor),
            detalle,
        };
    }

    function errorCruce(cruce, rolActor, sufijo) {
        return new ErrorNegocio(
            409,
            cruce.tipo === 'tutor' ? 'SOLAPAMIENTO_TUTOR' : 'SOLAPAMIENTO_ESTUDIANTE',
            mensajeSolapamiento(cruce, rolActor, sufijo)
        );
    }

    async function cargarSesion(codigo, transaccion) {
        if (!esCodigoValido(codigo)) {
            throw new ErrorNegocio(404, 'NO_ENCONTRADA', 'No encontramos la sesión indicada.');
        }
        const sesion = await repo.buscarPorCodigo(codigo, transaccion);
        if (!sesion) throw new ErrorNegocio(404, 'NO_ENCONTRADA', 'No encontramos la sesión indicada.');
        return sesion;
    }

    function exigirRol(sesion, usuario, rolRequerido, mensaje) {
        const rol = rolEn(sesion, usuario.id);
        if (rol !== rolRequerido) throw new ErrorNegocio(403, 'SIN_PERMISO', mensaje);
        return rol;
    }

    function exigirParticipante(sesion, usuario) {
        const rol = rolEn(sesion, usuario.id);
        if (!rol) {
            throw new ErrorNegocio(403, 'SIN_PERMISO', 'No tienes permiso sobre esta sesión.');
        }
        return rol;
    }

    function exigirEstado(sesion, permitidos, mensaje) {
        if (!permitidos.includes(sesion.estado)) throw new ErrorNegocio(409, 'TRANSICION_INVALIDA', mensaje);
    }

    async function buscarCruce(sesion, bloque, rolActor, sufijo, transaccion) {
        const candidatas = await repo.sesionesDeUsuariosEnFecha(
            [sesion.tutorId, sesion.estudianteId],
            bloque.fecha,
            transaccion
        );
        const cruce = buscarSolapamiento(candidatas, bloque, {
            tutorId: sesion.tutorId,
            estudianteId: sesion.estudianteId,
            excluirCodigo: sesion.codigo,
        });
        if (cruce) throw errorCruce(cruce, rolActor, sufijo);
    }

    // --- Consultas ---------------------------------------------------------------

    /** GET /api/sesiones?rol=&estado=&desde=&hasta= — sesiones de la persona autenticada. */
    async function listar(usuario, filtros = {}) {
        const { rol, estado, desde, hasta } = filtros;
        const campos = {};

        if (rol !== undefined && !['tutor', 'estudiante'].includes(rol)) {
            campos.rol = 'El rol debe ser "tutor" o "estudiante".';
        }
        if (estado !== undefined && !ESTADOS_VALIDOS.includes(estado)) campos.estado = 'Estado no válido.';
        if (desde !== undefined && !esFechaValida(desde)) campos.desde = 'Fecha inicial no válida (AAAA-MM-DD).';
        if (hasta !== undefined && !esFechaValida(hasta)) campos.hasta = 'Fecha final no válida (AAAA-MM-DD).';
        if (!campos.desde && !campos.hasta && desde && hasta && desde > hasta) {
            campos.hasta = 'La fecha final no puede ser anterior a la inicial.';
        }
        if (Object.keys(campos).length > 0) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Revisa los filtros indicados.', campos);
        }

        return repo.listar({ usuarioId: usuario.id, rol, estado, desde, hasta });
    }

    /** GET /api/sesiones/:codigo — solo para el tutor o el estudiante de la sesión. */
    async function obtener(usuario, codigo) {
        const sesion = await cargarSesion(codigo);
        exigirParticipante(sesion, usuario);
        return sesion;
    }

    /**
     * GET /api/sesiones/ocupados?tutorId=&desde=&hasta= — bloques con sesión programada de un tutor.
     * Es información pública y sin datos personales: la usan la ficha del tutor y la grilla de reemplazo.
     */
    async function bloquesOcupados(tutorId, desde, hasta) {
        const campos = {};
        if (typeof tutorId !== 'string' || tutorId.trim() === '') campos.tutorId = 'Indica el tutor.';

        const inicio = desde ?? fechaLima(ahora());
        const fin = hasta ?? sumarDias(inicio, 13);
        if (!esFechaValida(inicio)) campos.desde = 'Fecha inicial no válida (AAAA-MM-DD).';
        if (!esFechaValida(fin)) campos.hasta = 'Fecha final no válida (AAAA-MM-DD).';
        if (!campos.desde && !campos.hasta) {
            if (fin < inicio) campos.hasta = 'La fecha final no puede ser anterior a la inicial.';
            else if (diasEntre(inicio, fin) > MAX_DIAS_OCUPADOS) {
                campos.hasta = `El rango admite como máximo ${MAX_DIAS_OCUPADOS} días.`;
            }
        }
        if (Object.keys(campos).length > 0) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Revisa los datos ingresados.', campos);
        }

        return repo.bloquesOcupados(tutorId.trim(), inicio, fin);
    }

    // --- Solicitud (estudiante) --------------------------------------------------

    /**
     * POST /api/sesiones — la persona autenticada solicita una sesión como estudiante.
     * datos: { tutorId, curso: { codigo }, tema, modalidad, fecha, horaInicio, horaFin }
     */
    async function solicitar(usuario, datos) {
        const campos = { ...validarSolicitud(datos), ...validarBloque(datos, ahora()) };
        if (Object.keys(campos).length > 0) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Revisa los datos ingresados.', campos);
        }
        if (datos.tutorId === usuario.id) {
            throw new ErrorNegocio(422, 'VALIDACION', 'No puedes solicitar una sesión contigo mismo.');
        }

        return repo.transaccion(async (t) => {
            const tutor = await repo.buscarUsuario(datos.tutorId, t);
            const perfil = tutor ? await repo.buscarPerfilTutor(datos.tutorId, t) : null;
            if (!tutor || !perfil) {
                throw new ErrorNegocio(404, 'NO_ENCONTRADA', 'No encontramos al tutor indicado.');
            }
            if (tutor.estado !== 'activo' || !perfil.activo) {
                throw new ErrorNegocio(409, 'TUTOR_NO_DISPONIBLE', 'Este tutor no está disponible por ahora.');
            }

            // El nombre del curso sale de la base de datos, no de lo que envía el cliente.
            const curso = perfil.cursos.find((item) => item.codigo === datos.curso.codigo);
            const camposTutor = {};
            if (!curso) camposTutor.curso = 'El tutor no dicta este curso.';
            if (perfil.modalidad !== 'ambas' && perfil.modalidad !== datos.modalidad) {
                camposTutor.modalidad = `Este tutor solo atiende de forma ${perfil.modalidad}.`;
            }
            if (Object.keys(camposTutor).length > 0) {
                throw new ErrorNegocio(422, 'VALIDACION', 'Revisa los datos ingresados.', camposTutor);
            }

            const candidatas = await repo.sesionesDeUsuariosEnFecha([usuario.id, tutor.id], datos.fecha, t);
            const cruce = buscarSolapamiento(candidatas, datos, {
                tutorId: tutor.id,
                estudianteId: usuario.id,
                incluirPendientes: true,
            });
            if (cruce) throw errorCruce(cruce, 'estudiante', 'Elige otro bloque o cancela la sesión anterior.');

            return repo.crear(
                {
                    tutorId: tutor.id,
                    estudianteId: usuario.id,
                    cursoCodigo: curso.codigo,
                    cursoNombre: curso.nombre,
                    tema: datos.tema.trim(),
                    fecha: datos.fecha,
                    horaInicio: datos.horaInicio,
                    horaFin: datos.horaFin,
                    modalidad: datos.modalidad,
                    estado: ESTADOS.PENDIENTE,
                },
                evento('Solicitud enviada', usuario),
                fechaLima(ahora()).slice(0, 4),
                t
            );
        });
    }

    // --- Respuesta del tutor -----------------------------------------------------

    /** POST /api/sesiones/:codigo/aceptar — pendiente → programada. */
    async function aceptar(usuario, codigo) {
        return repo.transaccion(async (t) => {
            const sesion = await cargarSesion(codigo, t);
            exigirRol(sesion, usuario, 'tutor', 'Solo el tutor puede aceptar la solicitud.');
            exigirEstado(sesion, [ESTADOS.PENDIENTE], 'Solo se pueden aceptar solicitudes pendientes.');
            if (!bloqueVigente(sesion, ahora())) {
                throw new ErrorNegocio(409, 'BLOQUE_VENCIDO', 'El bloque solicitado ya pasó. Rechaza la solicitud o propón otro horario.');
            }
            await buscarCruce(sesion, sesion, 'tutor', 'Rechaza la solicitud o propón otro horario.', t);

            return repo.actualizar(
                codigo,
                {
                    estado: ESTADOS.PROGRAMADA,
                    enlaceSesion: sesion.modalidad === 'remota' ? enlaceParaSesion(codigo) : null,
                },
                [evento('Solicitud aceptada', usuario), evento('Sesión programada', 'sistema')],
                t
            );
        });
    }

    /** POST /api/sesiones/:codigo/rechazar — pendiente → rechazada (el motivo es obligatorio). */
    async function rechazar(usuario, codigo, motivo) {
        return repo.transaccion(async (t) => {
            const sesion = await cargarSesion(codigo, t);
            exigirRol(sesion, usuario, 'tutor', 'Solo el tutor puede rechazar la solicitud.');
            exigirEstado(sesion, [ESTADOS.PENDIENTE], 'Solo se pueden rechazar solicitudes pendientes.');

            const campos = validarMotivo(motivo);
            if (Object.keys(campos).length > 0) {
                throw new ErrorNegocio(422, 'VALIDACION', 'Revisa los datos ingresados.', campos);
            }
            const texto = motivo.trim();

            return repo.actualizar(
                codigo,
                { estado: ESTADOS.RECHAZADA, motivoRechazo: texto },
                [evento('Solicitud rechazada', usuario, texto)],
                t
            );
        });
    }

    // --- Propuesta de horario ----------------------------------------------------

    /**
     * POST /api/sesiones/:codigo/proponer-horario
     * El tutor puede proponer sobre una solicitud pendiente; cualquiera de las dos partes puede
     * reprogramar una sesión programada. La otra parte responde (aceptarPropuesta / rechazarPropuesta).
     * horario: { fecha, horaInicio, horaFin? } — si falta horaFin se conserva la duración original.
     */
    async function proponerHorario(usuario, codigo, horario, mensaje) {
        return repo.transaccion(async (t) => {
            const sesion = await cargarSesion(codigo, t);
            const rol = exigirParticipante(sesion, usuario);

            const permitidos = rol === 'tutor' ? [ESTADOS.PENDIENTE, ESTADOS.PROGRAMADA] : [ESTADOS.PROGRAMADA];
            exigirEstado(sesion, permitidos, 'No se puede proponer un nuevo horario en el estado actual de la sesión.');

            if (sesion.estado === ESTADOS.PROGRAMADA && !evaluarCancelacion(sesion, ahora()).permitido) {
                throw new ErrorNegocio(
                    422,
                    'FUERA_DE_VENTANA',
                    `Solo se puede reprogramar hasta ${HORAS_LIMITE_CANCELACION} horas antes del inicio.`
                );
            }

            const duracion = aMinutos(sesion.horaFin) - aMinutos(sesion.horaInicio);
            const bloque = {
                fecha: horario?.fecha,
                horaInicio: horario?.horaInicio,
                horaFin: horario?.horaFin ?? (typeof horario?.horaInicio === 'string' && /^\d{2}:\d{2}$/.test(horario.horaInicio)
                    ? sumarMinutos(horario.horaInicio, duracion)
                    : undefined),
            };
            const campos = validarBloque(bloque, ahora());
            const textoMensaje = typeof mensaje === 'string' ? mensaje.trim() : '';
            if (textoMensaje.length > MENSAJE_MAX) campos.mensaje = `El mensaje admite máximo ${MENSAJE_MAX} caracteres.`;
            if (
                !campos.fecha && !campos.horaInicio &&
                bloque.fecha === sesion.fecha && bloque.horaInicio === sesion.horaInicio && bloque.horaFin === sesion.horaFin
            ) {
                campos.horaInicio = 'Elige un horario distinto al actual.';
            }
            if (Object.keys(campos).length > 0) {
                throw new ErrorNegocio(422, 'VALIDACION', 'Revisa los datos ingresados.', campos);
            }

            await buscarCruce(sesion, bloque, rol, 'Elige otro bloque o cancela la sesión anterior.', t);

            return repo.actualizar(
                codigo,
                {
                    estado: ESTADOS.PROPUESTO,
                    horarioAlternativo: {
                        fecha: bloque.fecha,
                        horaInicio: bloque.horaInicio,
                        horaFin: bloque.horaFin,
                        propuestoPor: rol,
                        estadoPrevio: sesion.estado,
                        mensaje: textoMensaje,
                    },
                },
                [
                    evento(
                        'Horario alternativo propuesto',
                        usuario,
                        `Propone ${formatearFechaLarga(bloque.fecha)}, ${bloque.horaInicio} a ${bloque.horaFin}`
                    ),
                ],
                t
            );
        });
    }

    /** Carga la sesión y comprueba que la propuesta la responda la otra parte. */
    async function cargarPropuesta(usuario, codigo, t) {
        const sesion = await cargarSesion(codigo, t);
        const rol = exigirParticipante(sesion, usuario);
        exigirEstado(sesion, [ESTADOS.PROPUESTO], 'No hay una propuesta de horario pendiente de respuesta.');
        if (sesion.horarioAlternativo.propuestoPor === rol) {
            throw new ErrorNegocio(403, 'SIN_PERMISO', 'No puedes responder tu propia propuesta.');
        }
        return { sesion, rol };
    }

    /** POST /api/sesiones/:codigo/propuesta/aceptar — la sesión pasa al nuevo horario y queda programada. */
    async function aceptarPropuesta(usuario, codigo) {
        return repo.transaccion(async (t) => {
            const { sesion, rol } = await cargarPropuesta(usuario, codigo, t);
            const propuesta = sesion.horarioAlternativo;
            if (!bloqueVigente(propuesta, ahora())) {
                throw new ErrorNegocio(409, 'BLOQUE_VENCIDO', 'El horario propuesto ya pasó. Cancela la sesión o pide otra propuesta.');
            }
            await buscarCruce(sesion, propuesta, rol, 'Rechaza la propuesta o cancela la sesión anterior.', t);

            return repo.actualizar(
                codigo,
                {
                    fecha: propuesta.fecha,
                    horaInicio: propuesta.horaInicio,
                    horaFin: propuesta.horaFin,
                    horarioAlternativo: null,
                    estado: ESTADOS.PROGRAMADA,
                    enlaceSesion:
                        sesion.modalidad === 'remota' ? sesion.enlaceSesion ?? enlaceParaSesion(codigo) : null,
                },
                [evento('Propuesta aceptada', usuario), evento('Sesión programada', 'sistema')],
                t
            );
        });
    }

    /**
     * POST /api/sesiones/:codigo/propuesta/rechazar — si la propuesta venía de una sesión programada,
     * esta conserva su horario; si venía de una solicitud, la solicitud se cancela.
     */
    async function rechazarPropuesta(usuario, codigo) {
        return repo.transaccion(async (t) => {
            const { sesion, rol } = await cargarPropuesta(usuario, codigo, t);

            if (sesion.horarioAlternativo.estadoPrevio === ESTADOS.PROGRAMADA) {
                return repo.actualizar(
                    codigo,
                    { estado: ESTADOS.PROGRAMADA, horarioAlternativo: null },
                    [evento('Propuesta rechazada', usuario, 'La sesión mantiene su horario original.')],
                    t
                );
            }
            return repo.actualizar(
                codigo,
                { estado: ESTADOS.CANCELADA, canceladaPor: rol, horarioAlternativo: null },
                [evento('Propuesta rechazada', usuario), evento('Solicitud cancelada', 'sistema')],
                t
            );
        });
    }

    // --- Cancelación -------------------------------------------------------------

    /** POST /api/sesiones/:codigo/cancelar — cualquiera de las dos partes (programada: hasta 12 h antes). */
    async function cancelar(usuario, codigo) {
        return repo.transaccion(async (t) => {
            const sesion = await cargarSesion(codigo, t);
            const rol = exigirParticipante(sesion, usuario);

            exigirEstado(
                sesion,
                [ESTADOS.PENDIENTE, ESTADOS.PROPUESTO, ESTADOS.PROGRAMADA],
                'La sesión ya no se puede cancelar.'
            );
            if (rol === 'tutor' && sesion.estado === ESTADOS.PENDIENTE) {
                throw new ErrorNegocio(
                    409,
                    'TRANSICION_INVALIDA',
                    'Responde la solicitud: acéptala, recházala con motivo o propón otro horario.'
                );
            }
            const evaluacion = evaluarCancelacion(sesion, ahora());
            if (!evaluacion.permitido) throw new ErrorNegocio(422, 'FUERA_DE_VENTANA', evaluacion.motivo);

            return repo.actualizar(
                codigo,
                { estado: ESTADOS.CANCELADA, canceladaPor: rol, horarioAlternativo: null },
                [evento('Sesión cancelada', usuario, `Cancelada por el ${rol}`)],
                t
            );
        });
    }

    return {
        listar,
        obtener,
        bloquesOcupados,
        solicitar,
        aceptar,
        rechazar,
        proponerHorario,
        aceptarPropuesta,
        rechazarPropuesta,
        cancelar,
    };
}

export default crearServicioSesiones;
