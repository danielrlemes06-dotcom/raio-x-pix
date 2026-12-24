import { crc16Hex } from './crc16';
import { fail, ok } from './result';
import { isMerchantAccountTemplateId, parseTlv } from './tlv';
import type { BrCodeCrcStatus, BrCodeInspection, BrCodePixInfo, Result, TlvField } from './types';

const CRC_FIELD_ID = '63';
const CRC_LENGTH = 4;
const CRC_HEADER_LENGTH = 4; // "6304"
const HEX_4 = /^[0-9a-fA-F]{4}$/;

const PIX_GUI = 'br.gov.bcb.pix';

/**
 * Inspeciona um BR Code para fins de exibição: valida a estrutura TLV,
 * devolve os campos mesmo quando o CRC não confere, informa o status do CRC
 * e identifica se o Pix é estático (chave), dinâmico (URL) ou ausente.
 *
 * Erros de estrutura TLV são retornados como `Result` com erro; CRC inválido
 * não interrompe a inspeção e aparece em `crc.valid === false`.
 */
export function inspectBrCode(payload: string): Result<BrCodeInspection> {
  const parsedTlv = parseTlv(payload);
  if (!parsedTlv.ok) {
    return parsedTlv;
  }

  const fields = parsedTlv.value;
  const crc = checkCrc(payload, fields);

  return ok({
    fields,
    crc,
    pix: detectPix(fields),
  });
}

/**
 * Identifica o Pix presente nos campos de primeiro nível:
 * - template de conta (26–51) com GUI `br.gov.bcb.pix`;
 * - subcampo 25 presente → Pix dinâmico com URL;
 * - senão, subcampo 01 presente → Pix estático com chave;
 * - sem template Pix válido → nenhum.
 */
export function detectPix(fields: readonly TlvField[]): BrCodePixInfo {
  const template = fields.find((field) => {
    if (!isMerchantAccountTemplateId(field.id)) {
      return false;
    }
    return childValue(field, '00')?.toLowerCase() === PIX_GUI;
  });

  if (!template) {
    return { kind: 'none' };
  }

  const url = childValue(template, '25');
  if (url !== undefined) {
    return { kind: 'dynamic', url };
  }

  const key = childValue(template, '01');
  if (key !== undefined) {
    return { kind: 'static', key };
  }

  return { kind: 'none' };
}

function checkCrc(payload: string, fields: readonly TlvField[]): BrCodeCrcStatus {
  const outcome = checkCrcResult(payload, fields);
  if (!outcome.ok) {
    return { valid: false, error: outcome.error };
  }
  return { valid: true, informed: outcome.value.informed, calculated: outcome.value.calculated };
}

/**
 * Valida o campo 63 (CRC): presença, posição, tamanho, formato hexadecimal e
 * comparação com o CRC16 calculado sobre o payload até "6304" inclusive.
 */
export function checkCrcResult(
  payload: string,
  fields: readonly TlvField[],
): Result<{ informed: string; calculated: string }> {
  const lastField = fields[fields.length - 1];
  const crcField = fields.find((field) => field.id === CRC_FIELD_ID);

  if (!crcField) {
    return fail(
      'CRC_MISSING',
      'CRC ausente: o BR Code deve terminar com o campo 63 (CRC16) de tamanho 04.',
      payload.length,
    );
  }

  if (lastField !== crcField) {
    return fail(
      'CRC_NOT_LAST',
      'CRC fora de posição: o campo 63 (CRC16) deve ser o último campo do BR Code.',
      crcField.offset,
    );
  }

  if (crcField.value.length !== CRC_LENGTH) {
    return fail(
      'CRC_INVALID_LENGTH',
      `Tamanho inválido no campo 63 (CRC): esperados 4 caracteres, recebido ${crcField.value.length}.`,
      crcField.offset,
    );
  }

  if (!HEX_4.test(crcField.value)) {
    return fail(
      'CRC_INVALID_FORMAT',
      `CRC inválido no campo 63: esperados 4 dígitos hexadecimais, recebido "${crcField.value}".`,
      crcField.offset + CRC_HEADER_LENGTH,
    );
  }

  const coveredPayload = payload.slice(0, crcField.offset + CRC_HEADER_LENGTH);
  const calculated = crc16Hex(coveredPayload);
  const informed = crcField.value.toUpperCase();

  if (informed !== calculated) {
    return fail(
      'CRC_MISMATCH',
      `CRC inválido: informado ${informed}, calculado ${calculated}.`,
      crcField.offset + CRC_HEADER_LENGTH,
    );
  }

  return ok({ informed, calculated });
}

function childValue(field: TlvField, id: string): string | undefined {
  return field.children.find((child) => child.id === id)?.value;
}
