import type { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { supabaseAdmin } from '../config/supabase.js';
import { sendResponse, sendError } from '../config/response.helper.js';
import { IntOpCode } from '../config/intOpCodes.js';
import { createTicketSchema, updateTicketSchema } from '../schemas/tickets.schema.js';

type CreateTicketBody = z.infer<typeof createTicketSchema>['body'];
type UpdateTicketBody = z.infer<typeof updateTicketSchema>['body'];

// ─── CATÁLOGOS ────────────────────────────────────────────────────────────

export const listCatalogs = async (req: FastifyRequest, reply: FastifyReply) => {
  try {
    const { data: estados } = await supabaseAdmin.from('estados').select('*');
    const { data: prioridades } = await supabaseAdmin.from('prioridades').select('*').order('orden', { ascending: true });
    
    return sendResponse(reply, 200, IntOpCode.SUCCESS, { estados, prioridades }, 'Catálogos listados');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

// ─── TICKETS CRUD ─────────────────────────────────────────────────────────

export const listTickets = async (req: FastifyRequest, reply: FastifyReply) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('tickets')
      .select(`
        *,
        estados (nombre, color),
        prioridades (nombre),
        autor:profiles!autor_id (nombre_completo, username),
        asignado:profiles!asignado_id (nombre_completo, username),
        grupos (nombre),
        comentarios (
            *,
            profiles:autor_id (nombre_completo, username)
        ),
        historial_tickets (
            *,
            profiles:usuario_id (nombre_completo, username)
        )
      `)
      .order('creado_en', { ascending: false });
    
    if (error) throw error;
    
    return sendResponse(reply, 200, IntOpCode.SUCCESS, data, 'Tickets listados');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const createTicket = async (req: FastifyRequest<{ Body: CreateTicketBody }>, reply: FastifyReply) => {
  try {
    const { titulo, descripcion, grupo_id, autor_id, asignado_id, estado_id, prioridad_id } = req.body;
    
    // 1. Protección contra Duplicados (PRO)
    // Verificamos si existe un ticket idéntico del mismo autor en el último minuto
    const oneMinuteAgo = new Date(Date.now() - 60000).toISOString();
    const { data: duplicate } = await supabaseAdmin
      .from('tickets')
      .select('id')
      .eq('autor_id', autor_id)
      .eq('titulo', titulo)
      .eq('grupo_id', grupo_id)
      .gt('creado_en', oneMinuteAgo)
      .maybeSingle();

    if (duplicate) {
      return sendError(reply, 400, IntOpCode.VALIDATION_FAILED, 'Parece que ya intentaste crear este ticket recientemente. Por favor, espera un momento.');
    }

    // 2. Creación del Ticket
    const { data, error } = await supabaseAdmin
      .from('tickets')
      .insert({ titulo, descripcion, grupo_id, autor_id, asignado_id, estado_id, prioridad_id })
      .select()
      .single();
    
    if (error) throw error;
    
    // Registrar historial inicial
    await supabaseAdmin.from('historial_tickets').insert({
      ticket_id: data.id,
      usuario_id: autor_id,
      accion: 'Creación de Ticket',
      detalles: { titulo, prioridad_id }
    });

    return sendResponse(reply, 201, IntOpCode.SUCCESS, data, 'Ticket creado con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const updateTicket = async (req: FastifyRequest<{ Params: { id: string }, Body: UpdateTicketBody }>, reply: FastifyReply) => {
  try {
    const { id } = req.params;
    const body = req.body;
    
    const { data, error } = await supabaseAdmin
      .from('tickets')
      .update({ ...body })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;

    return sendResponse(reply, 200, IntOpCode.SUCCESS, data, 'Ticket actualizado con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const getStats = async (req: FastifyRequest, reply: FastifyReply) => {
  try {
    // 1. Conteos por estado
    const { data: estadosCount } = await supabaseAdmin
      .from('estados')
      .select('nombre, color, tickets(count)');

    // 2. Conteos por prioridad
    const { data: prioridadesCount } = await supabaseAdmin
      .from('prioridades')
      .select('nombre, tickets(count)');

    // 3. Conteos por grupo
    const { data: gruposCount } = await supabaseAdmin
      .from('grupos')
      .select('nombre, tickets(count)');
    
    // 4. Conteo total
    const { count: totalTickets } = await supabaseAdmin
      .from('tickets')
      .select('*', { count: 'exact', head: true });

    const stats = {
      total: totalTickets,
      por_estado: estadosCount,
      por_prioridad: prioridadesCount,
      por_grupo: gruposCount
    };

    return sendResponse(reply, 200, IntOpCode.SUCCESS, stats, 'Estadísticas generadas');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const deleteTicket = async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
  try {
    const { id } = req.params;
    
    const { error } = await supabaseAdmin
      .from('tickets')
      .delete()
      .eq('id', id);
    
    if (error) throw error;
    
    return sendResponse(reply, 200, IntOpCode.SUCCESS, [], 'Ticket eliminado con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const addComment = async (req: FastifyRequest<{ Params: { id: string }, Body: { autor_id: string, contenido: string } }>, reply: FastifyReply) => {
  try {
    const { id: ticket_id } = req.params;
    const { autor_id, contenido } = req.body;
    
    const { data, error } = await supabaseAdmin
      .from('comentarios')
      .insert({ ticket_id, autor_id, contenido })
      .select()
      .single();
      
    if (error) throw error;
    return sendResponse(reply, 201, IntOpCode.SUCCESS, data, 'Comentario agregado con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const addHistory = async (req: FastifyRequest<{ Params: { id: string }, Body: { usuario_id: string, accion: string, detalles: any } }>, reply: FastifyReply) => {
  try {
    const { id: ticket_id } = req.params;
    const { usuario_id, accion, detalles } = req.body;
    
    const { data, error } = await supabaseAdmin
      .from('historial_tickets')
      .insert({ ticket_id, usuario_id, accion, detalles })
      .select()
      .single();
      
    if (error) throw error;
    return sendResponse(reply, 201, IntOpCode.SUCCESS, data, 'Entrada de historial registrada');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};
