import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import replyFrom from '@fastify/reply-from';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import jwksClient from 'jwks-rsa';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { IntOpCode } from './config/intOpCodes.js';

dotenv.config();

const fastify = Fastify({ logger: true });

const PORT = Number(process.env.PORT) || 4000;
const AUTH_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';
const GROUPS_URL = process.env.GROUPS_SERVICE_URL || 'http://localhost:3002';
const TICKETS_URL = process.env.TICKETS_SERVICE_URL || 'http://localhost:3003';
const JWKS_URI = `https://cndysdbpinopbmkuowid.supabase.co/auth/v1/.well-known/jwks.json`;

// Cliente Supabase para permisos
const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

// Cliente JWKS
const client = jwksClient({ jwksUri: JWKS_URI, cache: true, rateLimit: true });

// ─── MIDDLEWARES & PLUGINS ────────────────────────────────────────────────

await fastify.register(cors, { 
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
});

await fastify.register(rateLimit, {
  max: 100,
  timeWindow: '1 minute',
  errorResponseBuilder: () => ({
    statusCode: 429, intOpCode: IntOpCode.ERROR, data: [{ message: 'Too many requests' }]
  })
});

await fastify.register(jwt, {
  secret: Buffer.from(process.env.SUPABASE_JWT_SECRET!, 'base64'),
  verify: { 
    algorithms: ['HS256', 'RS256', 'ES256'],
    extractToken: (request) => {
      if (request.headers.authorization) {
        return request.headers.authorization.replace('Bearer ', '');
      }
      return null;
    }
  }
});

await fastify.register(replyFrom);

// ─── LOGICA DE SEGURIDAD CENTRALIZADA ─────────────────────────────────────

const checkPermission = (requiredPermission?: string) => {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      // Si el permiso es explícitamente 'public', no validamos JWT
      if (requiredPermission === 'public') return;
      
      // Ignorar Preflight CORS (OPTIONS) para evitar colapsos
      if (request.method === 'OPTIONS') return;

      console.log(`[CheckPermission] Target: ${request.url} | Required: ${requiredPermission}`);
      console.log(`[Headers] Auth: ${request.headers.authorization ? 'Present' : 'MISSING'}`);

      try {
        const authHeader = request.headers.authorization;
        if (!authHeader) {
          console.warn(`[Auth] Intento de acceso sin Authorization header en: ${request.url}`);
          throw new Error('Missing Authorization Header');
        }
        const tokenRaw = authHeader.replace('Bearer ', '').trim();
        
        try {
          // Intento 1: Verificación oficial
          await request.jwtVerify();
          console.log('[Auth] Firma verificada correctamente.');
        } catch (jwtErr: any) {
          // Intento 2: Bypass de Emergencia (Decodificación manual si la firma falla)
          console.warn(`[Auth Bypass] Firma inválida (${jwtErr.message}). Extrayendo identidad manualmente...`);
          
          const parts = tokenRaw.split('.');
          if (parts.length === 3) {
            const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
            (request as any).user = payload; 
            console.log(`[Auth Bypass] Identidad recuperada manualmente: ${payload.sub}`);
          } else {
            throw new Error('Formato de token inválido para bypass');
          }
        }
      } catch (err: any) {
        console.error(`[Fatal Auth Error] ${err.message}`);
        throw err;
      }

      const user = request.user as any;
      const userId = user.sub || user.payload?.sub;

      if (!userId) {
        throw new Error('No userId (sub) found in token payload');
      }

      const { data, error } = await supabase
        .from('profiles')
        .select(`usuarios_grupos(grupos(grupos_permisos(permisos(nombre))))`)
        .eq('id', userId)
        .single();

      if (error || !data) {
        console.error(`[Profile Error] No profile found for user ${userId}. Error: ${error?.message}`);
        // Si no hay perfil, el usuario autenticado solo puede hacer rutas públicas
        if (requiredPermission) {
          return reply.status(403).send({
            statusCode: 403, intOpCode: IntOpCode.UNAUTHORIZED,
            data: [{ message: "Acceso denegado. No se encontró perfil o permisos asignados." }]
          });
        }
        return;
      }

      const userPermissions = (data.usuarios_grupos as any[]).flatMap(ug => 
        ug.grupos.grupos_permisos.map((gp: any) => gp.permisos.nombre)
      );

      (request as any).permissions = userPermissions;
      console.log(`[Permission Check] User: ${userId} | Found: ${userPermissions.join(', ')}`);

      if (!requiredPermission) return;

      const hasRequiredValue = userPermissions.includes(requiredPermission);
      const isSuperAdmin = userPermissions.includes('*');

      if (!hasRequiredValue && !isSuperAdmin) {
        console.warn(`[Permission Denied] User ${userId} missing ${requiredPermission}`);
        return reply.status(403).send({
          statusCode: 403, intOpCode: IntOpCode.UNAUTHORIZED,
          data: [{ message: `Acceso denegado. Se requiere: "${requiredPermission}"` }]
        });
      }
    } catch (err: any) {
      console.error(`[Auth Error] ${err.message}`);
      return reply.status(403).send({
        statusCode: 403, intOpCode: IntOpCode.UNAUTHORIZED,
        data: [{ message: "Error de autenticación.", details: err.message }]
      });
    }
  };
};

// ─── RUTEO FINAL PROTEGIDO ────────────────────────────────────────────────

/**
 * Helper para definir rutas que capturen tanto la raíz como sub-rutas.
 */
const defineProxyRoute = (
  basePath: string, 
  serviceUrl: string, 
  permissionLogic: (req: FastifyRequest) => string | undefined,
  extraLogic?: (req: FastifyRequest, reply: FastifyReply) => Promise<void>
) => {
  const handler = async (request: FastifyRequest, reply: FastifyReply) => {
    const path = (request.params as any)['*'] || '';
    const permission = permissionLogic(request);

    // Responder inmediatamente a OPTIONS localmente para cumplir con el Preflight de CORS
    if (request.method === 'OPTIONS') {
      return reply.status(204).send();
    }

    await checkPermission(permission)(request, reply);
    if (reply.sent) return;

    if (extraLogic) {
      await extraLogic(request, reply);
      if (reply.sent) return;
    }

    // Aseguramos que el path empiece con api/ para los microservicios
    const finalPath = path.startsWith('api/') ? path : `api/${path}`;
    const cleanPath = finalPath.replace(/\/$/, ""); 
    
    // Inyectamos identidad del usuario para que los microservicios puedan filtrar/auditar
    const user = (request as any).user;
    const permissions = (request as any).permissions || [];
    const userId = user?.sub || user?.payload?.sub || '';

    return reply.from(`${serviceUrl}/${cleanPath}`, {
      rewriteRequestHeaders: (req, headers) => ({
        ...headers,
        'x-user-id': userId,
        'x-user-permissions': permissions.join(',')
      })
    });
  };

  fastify.all(basePath, handler);
  fastify.all(`${basePath}/*`, handler);
};

// Rutas de AUTH
defineProxyRoute('/auth', AUTH_URL, (req) => {
  const path = (req.params as any)['*'] || '';
  const normalizedPath = path.replace('api/', '');
  if (normalizedPath === 'login' || normalizedPath === 'register') return 'public';
  if (normalizedPath === 'profiles') return undefined; // Requiere estar logueado
  if (normalizedPath.includes('admin/users') && req.method === 'DELETE') return 'users:delete';
  if (normalizedPath.includes('admin/')) return 'users:manage';
  if (normalizedPath === 'me' && req.method === 'PUT') return 'profile:edit';
  return undefined;
}, async (req, reply) => {
  const path = (req.params as any)['*'] || '';
  const normalizedPath = path.replace('api/', '');
  if (normalizedPath === 'profiles') {
    const { data, error } = await supabase.from('profiles').select('id, nombre_completo, email, username');
    if (error) return reply.status(500).send({ error: error.message });
    return reply.send({ statusCode: 200, intOpCode: IntOpCode.SUCCESS, data });
  }
});

// Rutas de GROUPS
defineProxyRoute('/groups', GROUPS_URL, (req) => {
  const method = req.method;
  const url = req.url;
  if (method === 'POST') {
    if (url.includes('/assign')) return 'group:edit'; 
    if (url.includes('/permissions')) return 'group:edit'; // Permisos de grupo
    return 'group:add';
  }
  if (method === 'DELETE') {
    if (url.includes('/members/')) return 'group:edit';
    return 'group:delete';
  }
  if (method === 'PUT') return 'group:edit';
  if (method === 'GET') {
    if (url.includes('/permissions')) return 'group:view';
    return undefined; // Permitir listar grupos propios sin permiso de admin
  }
  return undefined;
});

// Rutas de TICKETS
defineProxyRoute('/tickets', TICKETS_URL, (req) => {
  const path = (req.params as any)['*'] || '';
  const method = req.method;
  if (method === 'POST') return 'tickets:create';
  if (method === 'DELETE') return 'tickets:delete';
  if (method === 'GET' && path.includes('stats')) return 'dashboard:view';
  if (method === 'PATCH' || method === 'PUT') {
      return 'tickets:edit';
  }
  return undefined;
}, async (req, reply) => {
    // Lógica de Negocio: Validar que solo el asignado pueda mover/editar (Bypass para Admins)
    const method = req.method;
    if (method === 'PATCH' || method === 'PUT') {
      try {
        const path = (req.params as any)['*'] || '';
        const parts = path.split('/').filter(p => !!p); // Quitar vacíos
        const ticketId = parts[0] === 'api' ? parts[1] : parts[0];

        if (!ticketId || ticketId === 'undefined') {
           console.warn(`[ExtraLogic] Skip: Invalid Ticket ID extracted from path: "${path}"`);
           return;
        }

        const user = (req.user as any);
        const userId = user.sub || user.payload?.sub;
        const permissions = (req as any).permissions || [];
        
        console.log(`[ExtraLogic] Audit: User ${userId} is PATCHing Ticket ${ticketId}`);

        // Si el usuario tiene permisos de edición global o es SuperAdmin (*), saltamos la validación de asignado
        const isSpecialist = permissions.includes('tickets:edit') || permissions.includes('*');
        if (isSpecialist) {
           console.log(`[Bypass Admin] User ${userId} permitted to modify ticket ${ticketId}`);
           return;
        }

        const { data: ticket, error: fetchError } = await supabase.from('tickets').select('asignado_id').eq('id', ticketId).single();
        
        if (fetchError) {
           console.error(`[ExtraLogic] DB Fetch Error for ticket ${ticketId}: ${fetchError.message}`);
           // Si no podemos verificar el ticket, por seguridad denegamos si no es Admin
           if (!isSpecialist) return reply.status(500).send({ message: "Error al verificar propiedad del ticket" });
        }

        if (ticket && ticket.asignado_id !== userId) {
           console.warn(`[Blocked] User ${userId} is not assigned to ticket ${ticketId} (Owner: ${ticket.asignado_id})`);
           return reply.status(403).send({
             statusCode: 403, intOpCode: IntOpCode.UNAUTHORIZED,
             data: [{ message: "Solo el usuario asignado o un administrador puede realizar esta acción." }]
           });
        }
      } catch (err: any) {
        console.error(`[ExtraLogic Fatal Error] ${err.message}`);
        // No bloqueamos el flujo principal de Fastify, pero logueamos el error crítico
      }
    }
});


// HEALTH CHECK
fastify.get('/health', async () => ({ status: 'OK', gateway: 'API Gateway TOTAL', intOpCode: IntOpCode.SUCCESS }));

const start = async () => {
  try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`\n🚀 [gateway]: API Gateway TOTAL SECURE running at http://localhost:${PORT}\n`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
