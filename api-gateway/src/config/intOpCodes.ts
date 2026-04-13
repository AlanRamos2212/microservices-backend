/**
 * Catálogo de códigos de operación internos (Formato String PRO).
 * Ejemplo: "SxUS200" -> Success User Service 200
 */
export const IntOpCode = {
  SUCCESS: "SxUS200",
  ERROR: "ExUS500",
  VALIDATION_FAILED: "VxUS400",
  UNAUTHORIZED: "AxUS403",
  SERVER_ERROR: "ExUS500"
} as const;

export type IntOpCodeType = typeof IntOpCode[keyof typeof IntOpCode];
