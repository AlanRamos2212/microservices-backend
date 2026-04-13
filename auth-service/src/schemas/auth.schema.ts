import { z } from 'zod';

/**
 * Esquema de Login
 */
export const loginSchema = z.object({
  body: z.object({
    email: z.string().email('Email inválido'),
    password: z.string().min(1, 'Password requerido')
  })
});

/**
 * Esquema de Registro Público
 */
export const registerSchema = z.object({
  body: z.object({
    email: z.string().email('Email inválido'),
    password: z.string().min(6, 'El password debe tener al menos 6 caracteres'),
    nombre_completo: z.string().min(2, 'Nombre requerido (mínimo 2 caracteres)'),
    // Username: Alfanumérico + guiones bajos, mín 3 caracteres
    username: z.string()
      .min(3, 'Username requerido (mínimo 3 caracteres)')
      .regex(/^[a-zA-Z0-9_]+$/, 'El username solo permite letras, números y guiones bajos'),
    // Teléfono: Exactamente 10 dígitos
    telefono: z.string().regex(/^[0-9]{10}$/, 'El teléfono debe tener exactamente 10 dígitos'),
    direccion: z.string().min(3, 'Dirección requerida').optional(),
    // Fecha Inicio: Formato YYYY-MM-DD
    fecha_inicio: z.string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (formato: YYYY-MM-DD)')
      .optional()
  })
});

/**
 * Esquema para Administración (Añadir Usuarios)
 */
export const adminCreateSchema = z.object({
  body: z.object({
    email: z.string().email('Email inválido'),
    password: z.string().min(6, 'Password requerido (mínimo 6 caracteres)'),
    nombre_completo: z.string().min(2, 'Nombre requerido'),
    username: z.string()
      .min(3, 'Username requerido (mínimo 3 caracteres)')
      .regex(/^[a-zA-Z0-9_]+$/, 'El username solo permite letras, números y guiones bajos'),
    telefono: z.string().regex(/^[0-9]{10}$/, 'El teléfono debe tener exactamente 10 dígitos'),
    direccion: z.string().min(3, 'Dirección requerida').optional(),
    fecha_inicio: z.string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (formato: YYYY-MM-DD)')
      .optional(),
    grupo: z.string().optional() // Grupo opcional para asignación
  })
});
/**
 * Esquema para Administración (Actualizar Usuarios)
 */
export const adminUpdateSchema = z.object({
  body: z.object({
    email: z.string().email('Email inválido').optional(),
    password: z.string().min(6, 'Password debe tener al menos 6 caracteres').optional(),
    nombre_completo: z.string().min(2, 'Nombre requerido').optional(),
    username: z.string()
      .min(3, 'Username requerido (mínimo 3 caracteres)')
      .regex(/^[a-zA-Z0-9_]+$/, 'El username solo permite letras, números y guiones bajos')
      .optional(),
    telefono: z.string().regex(/^[0-9]{10}$/, 'El teléfono debe tener exactamente 10 dígitos').optional(),
    direccion: z.string().min(3, 'Dirección requerida').optional(),
    fecha_inicio: z.string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (formato: YYYY-MM-DD)')
      .optional()
  })
});
/**
 * Esquema para que el Usuario actualice su propio Perfil
 */
export const updateMeSchema = z.object({
  body: z.object({
    password: z.string().min(6, 'Password debe tener al menos 6 caracteres').optional(),
    nombre_completo: z.string().min(2, 'Nombre requerido').optional(),
    telefono: z.string().regex(/^[0-9]{10}$/, 'El teléfono debe tener exactamente 10 dígitos').optional(),
    direccion: z.string().min(3, 'Dirección requerida').optional(),
    fecha_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)').optional()
  })
});
