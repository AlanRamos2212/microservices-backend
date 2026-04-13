import type { FastifyReply } from 'fastify';
import type { IntOpCodeType } from './intOpCodes.js';

/**
 * Respuesta estándar del microservicio Fastify (Adaptada para FastifyReply).
 */
export function sendResponse(
  reply: FastifyReply,
  statusCode: number,
  intOpCode: IntOpCodeType,
  data: any = [],
  message: string = 'Operación exitosa'
) {
  const formattedData = Array.isArray(data) 
    ? data.map(item => ({ ...item, message }))
    : [{ ...data, message }];

  return reply.status(statusCode).send({
    statusCode,
    intOpCode,
    data: formattedData
  });
}

export function sendError(
  reply: FastifyReply,
  statusCode: number,
  intOpCode: IntOpCodeType,
  message: string,
  details: any = null
) {
  return reply.status(statusCode).send({
    statusCode,
    intOpCode,
    data: [
      {
        message,
        ...(details ? { details } : {})
      }
    ]
  });
}
