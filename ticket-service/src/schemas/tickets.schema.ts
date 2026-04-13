import { z } from 'zod';

export const createTicketSchema = z.object({
  body: z.object({
    titulo: z.string().min(5, 'El título del ticket debe tener al menos 5 caracteres'),
    descripcion: z.string().optional(),
    grupo_id: z.string().uuid('ID de grupo inválido'),
    autor_id: z.string().uuid('ID de autor inválido'),
    asignado_id: z.string().uuid('ID de asignado inválido').optional(),
    estado_id: z.string().uuid('ID de estado inválido'),
    prioridad_id: z.string().uuid('ID de prioridad inválida')
  })
});

export const updateTicketSchema = z.object({
  body: z.object({
    titulo: z.string().optional(),
    descripcion: z.string().optional(),
    asignado_id: z.string().uuid().optional(),
    estado_id: z.string().uuid().optional(),
    prioridad_id: z.string().uuid().optional(),
    fecha_final: z.string().optional()
  })
});
