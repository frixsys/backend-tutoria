import 'dotenv/config';
import jwt from 'jsonwebtoken';

/**
 * Herramienta de DESARROLLO: firma un JWT de prueba para un usuario existente, para
 * probar la API (src/tests/sesiones.http) mientras el login de HU-1 no esté en el backend.
 *
 *   npm run token -- u-101          (estudiante de los mockups)
 *   npm run token -- u-003          (tutor de los mockups)
 *
 * El token dura 8 horas y se firma con JWT_SECRET del archivo .env.
 */
if (process.env.NODE_ENV === 'production') {
    console.error('Esta herramienta no se debe usar en producción.');
    process.exit(1);
}

const id = process.argv[2];
if (!id) {
    console.error('Uso: npm run token -- <id-de-usuario>   (por ejemplo: npm run token -- u-101)');
    process.exit(1);
}
if (!process.env.JWT_SECRET) {
    console.error('Falta JWT_SECRET en el archivo .env');
    process.exit(1);
}

console.log(jwt.sign({ id }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '8h' }));
