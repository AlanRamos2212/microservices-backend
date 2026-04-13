import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { login, me, register, adminCreateUser, listUsers, deleteUser, updateProfile, adminUpdateUser } from '../controllers/auth.controller.js';
import { loginSchema, registerSchema, adminCreateSchema, adminUpdateSchema, updateMeSchema } from '../schemas/auth.schema.js';

export const authRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.post('/login', { schema: loginSchema }, login);
  fastify.post('/register', { schema: registerSchema }, register);
  fastify.get('/me', me);
  fastify.put('/me', { schema: updateMeSchema }, updateProfile);

  // Rutas administrativas (Proxy las protegerá con users:manage)
  fastify.post('/admin/users', { schema: adminCreateSchema }, adminCreateUser);
  fastify.get('/admin/users', listUsers);
  fastify.delete('/admin/users/:id', deleteUser);
  fastify.patch('/admin/users/:id', { schema: adminUpdateSchema }, adminUpdateUser);
};

export default authRoutes;
