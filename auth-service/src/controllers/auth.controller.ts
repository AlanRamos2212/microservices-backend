import type { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { supabase, supabaseAdmin } from '../config/supabase.js';
import { sendResponse, sendError } from '../config/response.helper.js';
import { IntOpCode } from '../config/intOpCodes.js';
import { loginSchema, registerSchema, adminCreateSchema } from '../schemas/auth.schema.js';

// Inferencia de tipos desde Zod para los cuerpos de las peticiones
type LoginBody = z.infer<typeof loginSchema>['body'];
type RegisterBody = z.infer<typeof registerSchema>['body'];
type AdminCreateBody = z.infer<typeof adminCreateSchema>['body'];

/**
 * Obtiene el perfil completo del usuario con grupos y permisos
 * Totalmente Tipado con la base de datos de Supabase.
 */
async function getUserProfileWithPermissions(userId: string) {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select(`
      id,
      username,
      email,
      nombre_completo,
      direccion,
      telefono,
      fecha_inicio,
      last_login,
      creado_en,
      usuarios_grupos (
        grupos (
          id,
          nombre,
          grupos_permisos (
            permisos (
              nombre
            )
          )
        )
      )
    `)
    .eq('id', userId)
    .single();

  if (error) throw error;
  if (!data) throw new Error('Usuario no encontrado');

  const grupos: string[] = [];
  const permisosSet = new Set<string>();

  const profileData = data as any; 
  const userGroups = profileData.usuarios_grupos ?? [];

  for (const ug of userGroups) {
    const grupo = ug.grupos;
    if (!grupo) continue;
    grupos.push(grupo.nombre);
    if (grupo.grupos_permisos) {
      for (const gp of grupo.grupos_permisos) {
        const permiso = gp.permisos;
        if (permiso?.nombre) permisosSet.add(permiso.nombre);
      }
    }
  }

  return {
    id: profileData.id,
    email: profileData.email,
    username: profileData.username,
    nombre_completo: profileData.nombre_completo,
    direccion: profileData.direccion || 'No especificada',
    telefono: profileData.telefono || '0000000000',
    fecha_inicio: profileData.fecha_inicio || '',
    creado_en: profileData.creado_en,
    grupos,
    permisos: Array.from(permisosSet),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// AUTH CONTROLLER (Fastify Version + Zod Typed)
// ─────────────────────────────────────────────────────────────────────────────
export const login = async (req: FastifyRequest<{ Body: LoginBody }>, reply: FastifyReply) => {
  try {
    const { email, password } = req.body;
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ email, password });
    if (authError) throw authError;

    const userId = authData.user.id;
    await supabaseAdmin.from('profiles').update({ last_login: new Date().toISOString() }).eq('id', userId);
    const profile = await getUserProfileWithPermissions(userId);

    return sendResponse(reply, 200, IntOpCode.SUCCESS, {
      token: authData.session?.access_token,
      refresh_token: authData.session?.refresh_token,
      expires_in: authData.session?.expires_in,
      user: profile
    }, 'Login exitoso');

  } catch (error: any) {
    return sendError(reply, 401, IntOpCode.UNAUTHORIZED, error.message);
  }
};



export const register = async (req: FastifyRequest<{ Body: RegisterBody }>, reply: FastifyReply) => {
  try {
    const { email, password, nombre_completo, username, telefono, direccion, fecha_inicio } = req.body;
    
    const { data: existingUser, error: checkError } = await supabaseAdmin
      .from('profiles')
      .select('username, email')
      .or(`username.eq."${username}",email.eq."${email}"`)
      .maybeSingle();

    if (checkError) console.error('🔴 Error al verificar usuario:', checkError);
    if (existingUser) {
      const conflictField = existingUser.username === username ? 'nombre de usuario' : 'correo electrónico';
      return sendError(reply, 400, IntOpCode.VALIDATION_FAILED, `El ${conflictField} ya está registrado`);
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { nombre_completo, username, telefono, direccion, fecha_inicio } }
    });

    if (error) {
      const msg = error.message.includes('Database error') 
        ? 'Error interno al guardar datos (username/email duplicado).'
        : error.message;
      throw new Error(msg);
    }
    
    return sendResponse(reply, 201, IntOpCode.SUCCESS, {
      id: data.user?.id, email, nombre_completo, username, telefono
    }, 'Usuario registrado correctamente');

  } catch (error: any) {
    return sendError(reply, 400, IntOpCode.ERROR, error.message);
  }
};

export const me = async (req: FastifyRequest, reply: FastifyReply) => {
  try {
    const userId = (req.user as any)?.sub || req.headers['x-user-id'] as string;
    
    if (!userId) {
      console.error('🔴 No se encontró userId en req.user ni en x-user-id');
      return sendError(reply, 401, IntOpCode.UNAUTHORIZED, 'No autenticado');
    }
    
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select(`
        *,
        usuarios_grupos (
          grupos (
            nombre
          )
        )
      `)
      .eq('id', userId)
      .single();

    if (error || !data) throw new Error('No se pudo encontrar el perfil');

    const profile = {
      ...data,
      grupos: (data.usuarios_grupos as any[]).map(ug => ug.grupos.nombre)
    };

    return sendResponse(reply, 200, IntOpCode.SUCCESS, profile, 'Perfil recuperado con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const listUsers = async (req: FastifyRequest, reply: FastifyReply) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select(`
        *,
        usuarios_grupos (
          grupos (
            nombre
          )
        )
      `);

    if (error || !data) throw error;

    const users = data.map((user: any) => ({
      ...user,
      grupos: (user.usuarios_grupos || []).map((ug: any) => ug.grupos?.nombre)
    }));

    return sendResponse(reply, 200, IntOpCode.SUCCESS, users, 'Usuarios listados con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const deleteUser = async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
  try {
    const { id } = req.params;
    
    // Eliminamos del perfil (auth.users se elimina por cascada si está configurado, 
    // pero aquí manejamos la tabla pública profiles)
    const { error } = await supabaseAdmin
      .from('profiles')
      .delete()
      .eq('id', id);
    
    if (error) throw error;
    
    return sendResponse(reply, 200, IntOpCode.SUCCESS, [], 'Usuario eliminado con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const updateProfile = async (req: FastifyRequest<{ Body: any }>, reply: FastifyReply) => {
  try {
    const userId = (req.user as any)?.sub || (req.headers['x-user-id'] as string);
    console.log(`[DEBUG] updateProfile - userId: ${userId}`);
    console.log(`[DEBUG] updateProfile - body:`, JSON.stringify(req.body));
    
    if (!userId) {
      console.error('🔴 No se encontró userId para actualizar perfil');
      return sendError(reply, 401, IntOpCode.UNAUTHORIZED, 'No autenticado');
    }
    const { password, ...metadata } = req.body;
    
    // 1. Si hay password, lo actualizamos vía Auth Admin API
    if (password) {
      console.log(`[Auth] Actualizando password para usuario: ${userId}`);
      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        password: password
      });
      if (authError) throw authError;
    }

    // 2. Actualizamos el resto de la metadata en la tabla profiles (Sanitizado)
    const profileUpdate: any = {};
    if (metadata.nombre_completo) profileUpdate.nombre_completo = metadata.nombre_completo;
    if (metadata.telefono) profileUpdate.telefono = metadata.telefono;
    if (metadata.direccion) profileUpdate.direccion = metadata.direccion;
    if (metadata.fecha_inicio) profileUpdate.fecha_inicio = metadata.fecha_inicio;

    const { data, error } = await supabaseAdmin
      .from('profiles')
      .update(profileUpdate)
      .eq('id', userId)
      .select()
      .single();
    
    if (error) throw error;
    
    return sendResponse(reply, 200, IntOpCode.SUCCESS, data, 'Perfil actualizado con éxito');
  } catch (error: any) {
    console.error('🔴 Error CRÍTICO en updateProfile:', error);
    
    let userMessage = 'Error interno en el servidor';
    if (error.message?.includes('date/time field value out of range')) {
      userMessage = 'Formato de fecha de nacimiento inválido o fuera de rango (ej: 2000-01-31)';
    } else if (error.message) {
      userMessage = `Fallo en la actualización: ${error.message}`;
    }

    return sendError(reply, 500, IntOpCode.SERVER_ERROR, userMessage, error);
  }
};



export const adminCreateUser = async (req: FastifyRequest<{ Body: AdminCreateBody }>, reply: FastifyReply) => {
  try {
    const { email, password, nombre_completo, username, telefono, direccion, fecha_inicio, grupo } = req.body;

    // 1. Verificación PREVIA: ¿Ya existe el username o email en profiles?
    const { data: existingUser } = await supabaseAdmin
      .from('profiles')
      .select('username, email')
      .or(`username.eq."${username}",email.eq."${email}"`)
      .maybeSingle();

    if (existingUser) {
      const conflictField = existingUser.username === username ? 'nombre de usuario' : 'correo electrónico';
      return sendError(reply, 400, IntOpCode.VALIDATION_FAILED, `El ${conflictField} ya está registrado`);
    }

    // 2. Si se pidió un grupo, verificamos que exista ANTES de crear el usuario (PRO)
    let grupoData = null;
    if (grupo) {
      const { data, error: gError } = await supabaseAdmin
        .from('grupos')
        .select('id')
        .eq('nombre', grupo)
        .single();

      if (gError || !data) {
        return sendError(reply, 400, IntOpCode.VALIDATION_FAILED, `Error: El grupo "${grupo}" no existe en la base de datos.`);
      }
      grupoData = data;
    }

    // 3. Crear usuario con confirmación automática
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nombre_completo, username, telefono, direccion, fecha_inicio }
    });

    if (authError) {
      console.error('🔴 Error en Supabase Admin CreateUser:', authError);
      const msg = authError.message.includes('Database error') 
        ? 'Error interno al guardar los datos. Verifica que el nombre de usuario sea único.'
        : authError.message;
      throw new Error(msg);
    }
    
    const newUserId = authData.user.id;

    // 4. Asignar el grupo verificado
    if (grupoData) {
      const { error: ugError } = await supabaseAdmin
        .from('usuarios_grupos')
        .insert({ usuario_id: newUserId, grupo_id: grupoData.id });
      
      if (ugError) {
        console.error('🔴 Error al asignar grupo:', ugError);
        return sendResponse(reply, 201, IntOpCode.SUCCESS, {
          id: newUserId, email, nombre_completo, username, telefono, grupo: grupo
        }, `Usuario "${nombre_completo}" creado, pero hubo un problema al asignarlo al grupo "${grupo}".`);
      }
    }

    return sendResponse(reply, 201, IntOpCode.SUCCESS, {
      id: newUserId, email, nombre_completo, username, telefono, grupo: grupo || null
    }, `Usuario "${nombre_completo}" creado con éxito${grupo ? ` y asignado al grupo "${grupo}"` : ''}.`);

  } catch (error: any) {
    console.error('❌ Error capturado en AdminCreateUser:', error.message);
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};
export const adminUpdateUser = async (req: FastifyRequest<{ Params: { id: string }, Body: any }>, reply: FastifyReply) => {
  try {
    const { id } = req.params;
    const { email, password, nombre_completo, username, telefono, direccion, fecha_inicio } = req.body;

    // 1. Actualización en Auth (Supabase Admin) si hay email o password
    const authUpdate: any = {};
    if (email) authUpdate.email = email;
    if (password) authUpdate.password = password;
    
    if (Object.keys(authUpdate).length > 0) {
      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(id, authUpdate);
      if (authError) throw authError;
    }

    // 2. Actualización en Perfil (Public)
    const profileUpdate: any = {};
    if (nombre_completo) profileUpdate.nombre_completo = nombre_completo;
    if (username) profileUpdate.username = username;
    if (telefono) profileUpdate.telefono = telefono;
    if (direccion) profileUpdate.direccion = direccion;
    if (fecha_inicio) profileUpdate.fecha_inicio = fecha_inicio;
    if (email) profileUpdate.email = email;

    if (Object.keys(profileUpdate).length > 0) {
      const { error: profError } = await supabaseAdmin
        .from('profiles')
        .update(profileUpdate)
        .eq('id', id);
      
      if (profError) throw profError;
    }

    return sendResponse(reply, 200, IntOpCode.SUCCESS, { id }, 'Usuario actualizado exitosamente por administrador');
  } catch (error: any) {
    console.error('❌ Error en adminUpdateUser:', error.message);
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};
