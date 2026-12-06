/**
 * Error de negocio con código HTTP. El manejador global (middlewares/errorHandler.js)
 * lo responde como { error: mensaje, detalles: { codigo, campos } }.
 *
 * Códigos de `codigo` usados por la agenda (HU-4):
 *   VALIDACION (422) · NO_ENCONTRADA (404) · SIN_PERMISO (403) · NO_AUTENTICADO (401)
 *   TRANSICION_INVALIDA (409) · SOLAPAMIENTO_TUTOR (409) · SOLAPAMIENTO_ESTUDIANTE (409)
 *   BLOQUE_VENCIDO (409 o 422) · FUERA_DE_VENTANA (422) · TUTOR_NO_DISPONIBLE (409)
 */
export class ErrorNegocio extends Error {
    /**
     * @param {number} statusCode Código HTTP
     * @param {string} codigo Código estable que usa el frontend para decidir qué mostrar
     * @param {string} mensaje Texto en español para la persona usuaria
     * @param {Record<string,string>} [campos] Errores por campo (validaciones)
     */
    constructor(statusCode, codigo, mensaje, campos = {}) {
        super(mensaje);
        this.name = 'ErrorNegocio';
        this.statusCode = statusCode;
        this.codigo = codigo;
        this.detalles = { codigo, campos };
    }
}

export default ErrorNegocio;
