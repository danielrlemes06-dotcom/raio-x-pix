import { ok } from './result';
import { inspectBrCode } from './inspect';
import type { ParsedBrCode, Result } from './types';

/**
 * Faz o parse completo de um BR Code: valida a estrutura TLV (incluindo os
 * subcampos de 26–51 e 62) e confere o CRC16 do campo 63.
 *
 * O CRC é calculado sobre todo o payload até "6304" inclusive, ou seja,
 * ignorando apenas os 4 dígitos hexadecimais finais.
 */
export function parseBrCode(payload: string): Result<ParsedBrCode> {
  const inspection = inspectBrCode(payload);
  if (!inspection.ok) {
    return inspection;
  }

  if (!inspection.value.crc.valid) {
    return { ok: false, error: inspection.value.crc.error };
  }

  return ok({
    raw: payload,
    fields: inspection.value.fields,
    crc: inspection.value.crc.informed,
  });
}
