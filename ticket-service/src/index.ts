import Fastify from 'fastify';
import cors from '@fastify/cors';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import dotenv from 'dotenv';
import { ticketRoutes } from './routes/tickets.routes.js';

dotenv.config();

const fastify = Fastify({
  logger: true,
}).withTypeProvider<ZodTypeProvider>();

// Configuración de Zod para Fastify
fastify.setValidatorCompiler(validatorCompiler);
fastify.setSerializerCompiler(serializerCompiler);

const PORT = Number(process.env.PORT) || 3003;

// Middleware
await fastify.register(cors, { origin: '*' });

// Rutas de Tickets (Prefijo api para consistencia)
await fastify.register(ticketRoutes, { prefix: '/api' });

// Health Check
fastify.get('/health', async () => {
  return { status: 'OK', service: 'Ticket Service', port: PORT };
});

const start = async () => {
  try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`\n🎫 [ticket-service]: Running at http://localhost:${PORT}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
