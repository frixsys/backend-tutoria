import 'dotenv/config';
import jwt from 'jsonwebtoken';

/**
 * Herramienta de DESARROLLO: firma un JWT de prueba para un usuario existente.
 *
 *   npm run token -- u-101
 *   npm run token -- u-003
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

console.log(
  jwt.sign({}, process.env.JWT_SECRET, {
    subject: id,
    algorithm: 'HS256',
    expiresIn: '8h',
  })
);
