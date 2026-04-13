import type { Request, Response, NextFunction } from 'express';
import type { ZodSchema } from 'zod';
import { sendError } from '../config/response.helper.js';
import { IntOpCode } from '../config/intOpCodes.js';

export const validate = (schema: ZodSchema) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      return next();
    } catch (error: any) {
      return sendError(
        res,
        400,
        IntOpCode.AUTH_VALIDATION_FAILED,
        'Validación fallida',
        error.errors
      );
    }
  };
