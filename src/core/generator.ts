import { crc16Hex } from './crc16';
import { ok } from './result';
import { normalizeText } from './text';
import type { Result, StaticPixError, StaticPixErrorCode, StaticPixInput } from './types';

const PIX_GUI = 'br.gov.bcb.pix';
const DEFAULT_TXID = '***';

const MAX_KEY_LENGTH = 77;
const MAX_NAME_LENGTH = 25;
const MAX_CITY_LENGTH = 15;
const MAX_DESCRIPTION_LENGTH = 72;
const MAX_TXID_LENGTH = 25;
const MAX_FIELD_26_LENGTH = 99;
const MAX_AMOUNT_LENGTH = 13;

/** Caracteres ASCII imprimíveis (espaço a ~). */
const PRINTABLE_ASCII = /^[\x20-\x7e]+$/;
const TXID_PATTERN = /^[A-Za-z0-9]+$/;
const AMOUNT_PATTERN = /^(\d+)(?:[.,](\d{1,2}))?$/;

function fail(code: StaticPixErrorCode, message: string): Result<string, StaticPixError> {
  return { ok: false, error: { code, message } };
}

/**
 * Gera um BR Code de Pix estático (reutilizável) com CRC16 válido.
 *
 * - `name` (campo 59) e `city` (campo 60) têm acentos removidos e são
 *   limitados a 25 e 15 caracteres.
 * - `description` (26.02) é opcional, tem acentos removidos, limite de 72
 *   caracteres e precisa caber junto com a chave no campo 26 (máx. 99).
 * - `amount` (54) é opcional e aceita vírgula ou ponto como decimal.
 * - `txid` (62.05) é opcional; vazio ou ausente vira "***".
 *
 * Os campos 00, 01 = "11" (estático), 52 = "0000" e 53 = "986" são fixos.
 */
export function generateStaticPix(input: StaticPixInput): Result<string, StaticPixError> {
  const key = input.key.trim();
  if (key.length === 0) {
    return fail('INVALID_KEY', 'Chave Pix obrigatória.');
  }
  if (key.length > MAX_KEY_LENGTH) {
    return fail(
      'INVALID_KEY',
      `Chave Pix muito longa: máximo de ${MAX_KEY_LENGTH} caracteres (atual: ${key.length}).`,
    );
  }
  if (!PRINTABLE_ASCII.test(key) || /\s/.test(key)) {
    return fail('INVALID_KEY', 'Chave Pix inválida: use apenas caracteres ASCII visíveis, sem espaços.');
  }

  const name = normalizeText(input.name);
  if (name.length === 0) {
    return fail('INVALID_NAME', 'Nome do recebedor obrigatório.');
  }
  if (name.length > MAX_NAME_LENGTH) {
    return fail(
      'INVALID_NAME',
      `Nome do recebedor muito longo: máximo de ${MAX_NAME_LENGTH} caracteres (atual: ${name.length}).`,
    );
  }
  if (!PRINTABLE_ASCII.test(name)) {
    return fail('INVALID_NAME', 'Nome do recebedor contém caracteres não suportados.');
  }

  const city = normalizeText(input.city);
  if (city.length === 0) {
    return fail('INVALID_CITY', 'Cidade do recebedor obrigatória.');
  }
  if (city.length > MAX_CITY_LENGTH) {
    return fail(
      'INVALID_CITY',
      `Cidade do recebedor muito longa: máximo de ${MAX_CITY_LENGTH} caracteres (atual: ${city.length}).`,
    );
  }
  if (!PRINTABLE_ASCII.test(city)) {
    return fail('INVALID_CITY', 'Cidade do recebedor contém caracteres não suportados.');
  }

  const description = normalizeText(input.description ?? '');
  if (description.length > 0) {
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      return fail(
        'INVALID_DESCRIPTION',
        `Descrição muito longa: máximo de ${MAX_DESCRIPTION_LENGTH} caracteres (atual: ${description.length}).`,
      );
    }
    if (!PRINTABLE_ASCII.test(description)) {
      return fail('INVALID_DESCRIPTION', 'Descrição contém caracteres não suportados.');
    }
  }

  const amountResult = normalizeAmount(input.amount);
  if (!amountResult.ok) {
    return amountResult;
  }
  const amount = amountResult.value;

  const txidResult = normalizeTxid(input.txid);
  if (!txidResult.ok) {
    return txidResult;
  }
  const txid = txidResult.value;

  const merchantAccountInfo =
    encodeField('00', PIX_GUI) +
    encodeField('01', key) +
    (description.length > 0 ? encodeField('02', description) : '');

  if (merchantAccountInfo.length > MAX_FIELD_26_LENGTH) {
    return fail(
      'FIELD_26_TOO_LONG',
      `Conteúdo do campo 26 (dados do Pix) excede o limite de ${MAX_FIELD_26_LENGTH} caracteres (atual: ${merchantAccountInfo.length}). Reduza a chave ou a descrição.`,
    );
  }

  const additionalData = encodeField('05', txid);

  const payloadWithoutCrc = [
    encodeField('00', '01'),
    encodeField('01', '11'),
    encodeField('26', merchantAccountInfo),
    encodeField('52', '0000'),
    encodeField('53', '986'),
    amount !== null ? encodeField('54', amount) : '',
    encodeField('58', 'BR'),
    encodeField('59', name),
    encodeField('60', city),
    encodeField('62', additionalData),
    '6304',
  ].join('');

  return ok(payloadWithoutCrc + crc16Hex(payloadWithoutCrc));
}

/**
 * Valida e normaliza o valor para o formato do campo 54: sem separador de
 * milhar, ponto decimal e exatamente duas casas (ex.: "10,5" → "10.50").
 * Retorna null quando ausente/vazio.
 */
function normalizeAmount(raw: string | undefined): Result<string | null, StaticPixError> {
  if (raw === undefined) {
    return ok(null);
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return ok(null);
  }

  const match = AMOUNT_PATTERN.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: {
        code: 'INVALID_AMOUNT',
        message:
          'Valor inválido: informe apenas números, com até duas casas decimais (ex.: 10,50 ou 10.50).',
      },
    };
  }

  const integerDigits = match[1] ?? '';
  const decimalDigits = (match[2] ?? '').padEnd(2, '0');
  const integerPart = integerDigits.replace(/^0+(?=\d)/, '');
  const normalized = `${integerPart}.${decimalDigits}`;

  if (integerPart === '0' && decimalDigits === '00') {
    return {
      ok: false,
      error: { code: 'INVALID_AMOUNT', message: 'Valor deve ser maior que zero.' },
    };
  }
  if (normalized.length > MAX_AMOUNT_LENGTH) {
    return {
      ok: false,
      error: { code: 'INVALID_AMOUNT', message: 'Valor muito alto: máximo de 9999999999.99.' },
    };
  }

  return ok(normalized);
}

/** Normaliza o txid (62.05). Ausente, vazio ou "***" vira "***". */
function normalizeTxid(raw: string | undefined): Result<string, StaticPixError> {
  const txid = normalizeText(raw ?? '');
  if (txid.length === 0 || txid === DEFAULT_TXID) {
    return ok(DEFAULT_TXID);
  }
  if (txid.length > MAX_TXID_LENGTH) {
    return fail(
      'INVALID_TXID',
      `Identificador muito longo: máximo de ${MAX_TXID_LENGTH} caracteres (atual: ${txid.length}).`,
    );
  }
  if (!TXID_PATTERN.test(txid)) {
    return fail(
      'INVALID_TXID',
      'Identificador inválido: use apenas letras e números (sem espaços ou símbolos).',
    );
  }
  return ok(txid);
}

/** Codifica um campo TLV (ID de 2 dígitos, tamanho decimal de 2 dígitos). */
function encodeField(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}
