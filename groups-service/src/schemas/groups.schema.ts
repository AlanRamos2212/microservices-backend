import { z } from 'zod';

export const createGroupSchema = z.object({
  body: z.object({
    nombre: z.string().min(2, 'El nombre del grupo debe tener al menos 2 caracteres'),
    descripcion: z.string().optional(),
    creador_id: z.string().uuid('ID de creador inválido').optional()
  })
});

export const assignUserSchema = z.object({
  body: z.object({
    usuario_id: z.string().uuid('ID de usuario inválido').optional(),
    email: z.string().email('Email inválido').optional(),
    grupo_id: z.string().uuid('ID de grupo inválido')
  })
});
