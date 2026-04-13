import type { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { supabaseAdmin } from '../config/supabase.js';
import { sendResponse, sendError } from '../config/response.helper.js';
import { IntOpCode } from '../config/intOpCodes.js';
import { createGroupSchema, assignUserSchema } from '../schemas/groups.schema.js';

type CreateGroupBody = z.infer<typeof createGroupSchema>['body'];
type AssignUserBody = z.infer<typeof assignUserSchema>['body'];

export const listGroups = async (req: FastifyRequest, reply: FastifyReply) => {
  try {
    const userId = req.headers['x-user-id'] as string;
    const userPermissions = (req.headers['x-user-permissions'] as string || '').split(',');
    const isAdmin = userPermissions.includes('group:view') || userPermissions.includes('*');

    let query = supabaseAdmin.from('grupos').select('*, usuarios_grupos(usuario_id, profiles(nombre_completo, username, email))');
    
    // Si no es admin, filtramos para que solo vea los grupos donde está asignado
    if (!isAdmin && userId) {
      const { data: myGroupIds } = await supabaseAdmin
        .from('usuarios_grupos')
        .select('grupo_id')
        .eq('usuario_id', userId);
        
      const ids = (myGroupIds || []).map(g => g.grupo_id);
      query = query.in('id', ids);
    }

    const { data, error } = await query;
    
    if (error) throw error;
    
    return sendResponse(reply, 200, IntOpCode.SUCCESS, data, 'Grupos listados');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const createGroup = async (req: FastifyRequest<{ Body: CreateGroupBody }>, reply: FastifyReply) => {
  try {
    const { nombre, descripcion, creador_id } = req.body;
    
    const { data, error } = await supabaseAdmin
      .from('grupos')
      .insert({ nombre, descripcion, creador_id })
      .select()
      .single();
    
    if (error) {
      const msg = error.message.includes('duplicate key') 
        ? `El grupo "${nombre}" ya existe` 
        : error.message;
      return sendError(reply, 400, IntOpCode.VALIDATION_FAILED, msg);
    }
    
    return sendResponse(reply, 201, IntOpCode.SUCCESS, data, 'Grupo creado con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const assignUser = async (req: FastifyRequest<{ Body: AssignUserBody }>, reply: FastifyReply) => {
  try {
    let { usuario_id, email, grupo_id } = req.body;
    
    // Si viene email, resolvemos el ID
    if (email && !usuario_id) {
       const { data: profile, error: profileError } = await supabaseAdmin
         .from('profiles')
         .select('id')
         .or(`email.eq."${email}",username.eq."${email}"`)
         .single();
         
       if (profileError || !profile) {
         return sendError(reply, 404, IntOpCode.NOT_FOUND, `Usuario "${email}" no encontrado`);
       }
       usuario_id = profile.id;
    }

    if (!usuario_id) {
        return sendError(reply, 400, IntOpCode.VALIDATION_FAILED, 'Se requiere usuario_id o email');
    }

    const { error } = await supabaseAdmin
      .from('usuarios_grupos')
      .insert({ usuario_id, grupo_id });
    
    if (error) {
      const msg = error.message.includes('duplicate key') 
        ? 'El usuario ya pertenece a este grupo' 
        : error.message;
      return sendError(reply, 400, IntOpCode.VALIDATION_FAILED, msg);
    }
    
    return sendResponse(reply, 201, IntOpCode.SUCCESS, [], 'Usuario asignado al grupo con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const updateGroup = async (req: FastifyRequest<{ Params: { id: string }, Body: CreateGroupBody }>, reply: FastifyReply) => {
  try {
    const { id } = req.params;
    const { nombre, descripcion } = req.body;
    
    const { data, error } = await supabaseAdmin
      .from('grupos')
      .update({ nombre, descripcion })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    
    return sendResponse(reply, 200, IntOpCode.SUCCESS, data, 'Grupo actualizado con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const deleteGroup = async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
  try {
    const { id } = req.params;
    
    const { error } = await supabaseAdmin
      .from('grupos')
      .delete()
      .eq('id', id);
    
    if (error) throw error;
    
    return sendResponse(reply, 200, IntOpCode.SUCCESS, [], 'Grupo eliminado con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const removeMember = async (req: FastifyRequest<{ Params: { id: string, email: string } }>, reply: FastifyReply) => {
  try {
    const { id: grupo_id, email } = req.params;
    
    // Resolvemos el email a usuario_id mediante el join de profiles
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .single();
      
    if (profileError || !profile) {
      return sendError(reply, 404, IntOpCode.NOT_FOUND, `Usuario con email "${email}" no encontrado`);
    }
    
    const { error } = await supabaseAdmin
      .from('usuarios_grupos')
      .delete()
      .match({ usuario_id: profile.id, grupo_id });
      
    if (error) throw error;
    
    return sendResponse(reply, 200, IntOpCode.SUCCESS, [], 'Usuario removido del grupo con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const listPermissions = async (req: FastifyRequest, reply: FastifyReply) => {
  try {
    const { data, error } = await supabaseAdmin.from('permisos').select('*');
    if (error) throw error;
    return sendResponse(reply, 200, IntOpCode.SUCCESS, data, 'Catálogo de permisos listado');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const getGroupPermissions = async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
  try {
    const { id: grupo_id } = req.params;
    const { data, error } = await supabaseAdmin
      .from('grupos_permisos')
      .select('permiso_id, permisos(nombre)')
      .eq('grupo_id', grupo_id);
    
    if (error) throw error;
    return sendResponse(reply, 200, IntOpCode.SUCCESS, data, 'Permisos del grupo listados');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};

export const updateGroupPermissions = async (req: FastifyRequest<{ Params: { id: string }, Body: { permissions: string[] } }>, reply: FastifyReply) => {
  try {
    const { id: grupo_id } = req.params;
    const { permissions: permiso_ids } = req.body;

    // 1. Borrar permisos actuales
    await supabaseAdmin.from('grupos_permisos').delete().eq('grupo_id', grupo_id);

    // 2. Insertar nuevos
    if (permiso_ids && permiso_ids.length > 0) {
      const inserts = permiso_ids.map(p_id => ({ grupo_id, permiso_id: p_id }));
      const { error } = await supabaseAdmin.from('grupos_permisos').insert(inserts);
      if (error) throw error;
    }

    return sendResponse(reply, 200, IntOpCode.SUCCESS, [], 'Permisos del grupo actualizados con éxito');
  } catch (error: any) {
    return sendError(reply, 500, IntOpCode.SERVER_ERROR, error.message);
  }
};
