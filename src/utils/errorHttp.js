export default function errorHttp(statusCode, mensaje, detalles = null) {
  return Object.assign(new Error(mensaje), { statusCode, detalles });
}
