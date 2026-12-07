import 'dotenv/config';
import pg from 'pg';
import 'pg-hstore';
import { Sequelize } from 'sequelize';

const poolConfig = {
  max: 5,
  min: 0,
  idle: 10000,
  acquire: 30000,
};

function crearInstanciaSequelize() {
  const url = process.env.DATABASE_URL?.trim();

  if (url) {
    const esLocal =
      /\/\/[^/]*(localhost|127\.0\.0\.1)/i.test(url) ||
      /sslmode=disable/i.test(url);

    return new Sequelize(url, {
      dialect: 'postgres',
      dialectModule: pg,
      logging: false,
      pool: poolConfig,
      ...(esLocal
        ? {}
        : {
            dialectOptions: {
              ssl: {
                require: true,
                rejectUnauthorized: false,
              },
            },
          }),
    });
  }

  return new Sequelize(
    process.env.DB_NAME,
    process.env.DB_USER,
    process.env.DB_PASSWORD,
    {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 5432,
      dialect: 'postgres',
      dialectModule: pg,
      logging: false,
      pool: poolConfig,
    }
  );
}

/**
 * Instancia principal de Sequelize conectada a PostgreSQL (local o Neon Serverless).
 */
export const sequelize = crearInstanciaSequelize();

export default sequelize;
