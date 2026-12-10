// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

/**
 * Error model shared by the HTTP layer, the CLI and the EWS client.
 *
 * Every error carries a stable machine-readable `code`; user-facing text is a
 * fallback for logs and for clients that do not translate the code. The panel
 * and the CLI translate the code themselves, so an English UI never depends on
 * a Chinese server string.
 */
export const ERROR_STATUS = {
  EWS_INVALID: 400,
  INVALID_CONFIG: 400,
  MISSING_PASSWORD: 400,
  PAYLOAD_TOO_LARGE: 413,
  METHOD_NOT_ALLOWED: 405,
  EWS_CREDENTIALS: 401,
  EWS_NOT_FOUND: 404,
  NOT_FOUND: 404,
  NOT_CONFIGURED: 409,
  EWS_TIMEOUT: 504,
  EWS_UNREACHABLE: 502,
  EWS_AUTH: 502,
  EWS_HTTP: 502,
  EWS_FAULT: 502,
  TOO_MANY_REQUESTS: 429,
  INTERNAL: 500,
};

const NETWORK_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', 'EHOSTUNREACH', 'EAI_AGAIN', 'EPIPE']);

export class MailError extends Error {
  constructor(code, message, options = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = 'MailError';
    this.code = code;
    this.status = options.status ?? ERROR_STATUS[code] ?? 500;
  }
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

/** Convert any thrown value into the JSON error envelope used by the HTTP API. */
export function publicError(error) {
  if (error instanceof MailError) {
    return { status: error.status, error: { code: error.code, message: error.message } };
  }
  if (NETWORK_CODES.has(error?.code)) {
    return {
      status: 502,
      error: { code: 'EWS_UNREACHABLE', message: `无法连接 EWS 地址：${messageOf(error)}` },
    };
  }
  if (error?.code === 'INVALID_CONFIG') {
    return { status: 400, error: { code: 'INVALID_CONFIG', message: messageOf(error) } };
  }
  if (error?.name === 'AbortError' || error?.code === 'ERR_CANCELED') {
    return { status: 504, error: { code: 'EWS_TIMEOUT', message: '连接 Exchange 超时' } };
  }
  return { status: 500, error: { code: 'INTERNAL', message: messageOf(error) } };
}
