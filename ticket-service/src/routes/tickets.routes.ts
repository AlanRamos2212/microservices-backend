import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { listCatalogs, listTickets, createTicket, updateTicket, getStats, deleteTicket, addComment, addHistory } from '../controllers/tickets.controller.js';
import { createTicketSchema, updateTicketSchema } from '../schemas/tickets.schema.js';

export const ticketRoutes: FastifyPluginAsyncZod = async (fastify) => {
  // Catálogos y Estadísticas
  fastify.get('/catalogs', listCatalogs);
  fastify.get('/stats', getStats);
  
  // Tickets
  fastify.get('/', listTickets);
  fastify.post('/', { schema: createTicketSchema }, createTicket);
  fastify.patch('/:id', { schema: updateTicketSchema }, updateTicket);
  fastify.delete('/:id', deleteTicket);

  // Comentarios e Historial
  fastify.post('/:id/comments', addComment);
  fastify.post('/:id/history', addHistory);
};
