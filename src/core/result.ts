import type { BrCodeError, BrCodeErrorCode, Result } from './types';

export function ok<T, E = BrCodeError>(value: T): Result<T, E> {
  return { ok: true, value };
}

export function fail<T = never>(code: BrCodeErrorCode, message: string, offset: number): Result<T> {
  return { ok: false, error: { code, message, offset } };
}
