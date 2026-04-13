import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { listGroups, createGroup, assignUser, updateGroup, deleteGroup, removeMember, listPermissions, getGroupPermissions, updateGroupPermissions } from '../controllers/groups.controller.js';
import { createGroupSchema, assignUserSchema } from '../schemas/groups.schema.js';

export const groupRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get('/', listGroups);
  fastify.post('/', { schema: createGroupSchema }, createGroup);
  fastify.post('/assign', { schema: assignUserSchema }, assignUser);
  fastify.put('/:id', { schema: createGroupSchema }, updateGroup);
  fastify.delete('/:id', deleteGroup);
  fastify.delete('/:id/members/:email', removeMember);

  // Gestión de Permisos por Grupo
  fastify.get('/permissions', listPermissions);
  fastify.get('/:id/permissions', getGroupPermissions);
  fastify.post('/:id/permissions', updateGroupPermissions);
};
