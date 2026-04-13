import Fastify from 'fastify';
import cors from '@fastify/cors';
import dotenv from 'dotenv';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import authRoutes from './routes/auth.routes.js';

dotenv.config();

const fastify = Fastify({
  logger: true,
}).withTypeProvider<ZodTypeProvider>();

const port = Number(process.env.PORT) || 3001;

// Configuración de Zod para Fastify (Validación PRO nativa)
fastify.setValidatorCompiler(validatorCompiler);
fastify.setSerializerCompiler(serializerCompiler);

// Middlewares (Plugins en Fastify)
await fastify.register(cors);

// Registro de rutas (Plugins)
await fastify.register(authRoutes, { prefix: '/api' });

// Ruta de salud
fastify.get('/health', async () => {
  return { status: 'OK', message: 'Auth Backend (Fastify PRO) is running' };
});

const start = async () => {
  try {
    await fastify.listen({ port, host: '0.0.0.0' });
    console.log(`[server]: Fastify PRO Server is running at http://localhost:${port}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
