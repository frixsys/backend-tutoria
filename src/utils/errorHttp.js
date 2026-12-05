export default function errorHttp(statusCode, mensaje) {
  return Object.assign(new Error(mensaje), { statusCode });
}
