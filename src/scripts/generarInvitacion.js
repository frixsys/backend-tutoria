import {
  randomBytes,
  randomUUID,
  createHash
} from 'node:crypto';

import sequelize from '../config/database.js';
import InvitacionCoordinador from '../models/InvitacionCoordinador.js';
import Usuario from '../models/Usuario.js';

async function main() {

  try {

    const correo = String(process.argv[2] ?? '')
      .trim()
      .toLowerCase();

    if (
      !/^[^\s@]+@ulima\.edu\.pe$/.test(correo) ||
      correo.length > 150
    ) {

      throw new Error(
        'Debes indicar un correo @ulima.edu.pe.'
      );
    }

    await sequelize.authenticate();

    const existente = await Usuario.findOne({
      where: { correo }
    });

    if (existente) {
      throw new Error('El correo ya esta registrado.');
    }

    const token = randomBytes(32).toString('hex');

    const tokenHash = createHash('sha256')
      .update(token)
      .digest('hex');

    await InvitacionCoordinador.create({
      id: randomUUID(),
      correo,
      tokenHash,
      expiraEn: new Date(
        Date.now() + 24 * 60 * 60 * 1000
      ),
      utilizado: false
    });

    const frontendUrl =
      process.env.FRONTEND_URL ||
      'http://localhost:5173';

    const enlace = new URL(
      '/registro-coordinador',
      frontendUrl
    );

    enlace.searchParams.set('token', token);
    enlace.searchParams.set('correo', correo);

    console.log('Invitacion generada correctamente.');
    console.log('Correo:', correo);
    console.log('Vigencia: 24 horas.');
    console.log('Enlace:', enlace.toString());

  } catch (error) {

    console.error(error.message);
    process.exitCode = 1;

  } finally {

    await sequelize.close();

  }
}

main();
