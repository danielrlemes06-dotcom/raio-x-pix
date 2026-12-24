import { fail, ok } from './result';
import type { Result, TlvField } from './types';

const TWO_DIGITS = /^[0-9]{2}$/;

/**
 * IDs de merchant account information (26–51), que carregam subcampos TLV
 * de contas de pagamento (ex.: Pix) no BR Code (EMV QRCPS MPM).
 */
export function isMerchantAccountTemplateId(id: string): boolean {
  if (!TWO_DIGITS.test(id)) {
    return false;
  }

  const numericId = Number(id);
  return numericId >= 26 && numericId <= 51;
}

/**
 * IDs que carregam subcampos TLV no BR Code: merchant account information
 * (26–51) e additional data field template (62).
 */
export function isBrCodeTemplateId(id: string): boolean {
  return isMerchantAccountTemplateId(id) || id === '62';
}

interface ParseLevelOptions {
  /** Só o nível raiz interpreta IDs de template; subcampos são valores opacos. */
  readonly allowTemplates: boolean;
  /** Caminho dos campos pais, para mensagens de erro (ex.: ["26"]). */
  readonly path: readonly string[];
}

/**
 * Faz o parse TLV de um BR Code: cada campo tem ID (2 dígitos), tamanho
 * (2 dígitos, 01–99) e valor. Os campos 26–51 e 62 têm o valor interpretado
 * como subcampos TLV.
 */
export function parseTlv(input: string): Result<readonly TlvField[]> {
  if (input.length === 0) {
    return fail('EMPTY_INPUT', 'Entrada vazia: informe um BR Code para analisar.', 0);
  }

  return parseLevel(input, 0, input.length, { allowTemplates: true, path: [] });
}

function parseLevel(
  source: string,
  start: number,
  end: number,
  options: ParseLevelOptions,
): Result<readonly TlvField[]> {
  const fields: TlvField[] = [];
  const seenIds = new Set<string>();
  let offset = start;

  while (offset < end) {
    const fieldStart = offset;
    const remaining = end - offset;

    if (remaining < 4) {
      return fail(
        'TRUNCATED_INPUT',
        `Entrada truncada${inField(options.path)}: cabeçalho TLV incompleto na posição ${fieldStart + 1} (faltam ${4 - remaining} de 4 caracteres).`,
        fieldStart,
      );
    }

    const id = source.slice(fieldStart, fieldStart + 2);
    if (!TWO_DIGITS.test(id)) {
      return fail(
        'INVALID_ID',
        `ID TLV inválido${inField(options.path)} na posição ${fieldStart + 1}: esperados 2 dígitos, recebido "${id}".`,
        fieldStart,
      );
    }

    const lengthStart = fieldStart + 2;
    const lengthText = source.slice(lengthStart, lengthStart + 2);
    const fieldPath = [...options.path, id];
    const fieldLabel = fieldPath.join('.');

    if (!TWO_DIGITS.test(lengthText) || lengthText === '00') {
      return fail(
        'INVALID_LENGTH',
        `Tamanho inválido no campo ${fieldLabel} (posição ${lengthStart + 1}): esperados 2 dígitos de 01 a 99, recebido "${lengthText}".`,
        lengthStart,
      );
    }

    if (seenIds.has(id)) {
      return fail(
        'DUPLICATE_ID',
        `ID TLV repetido no campo ${fieldLabel}: cada ID pode aparecer apenas uma vez no mesmo nível.`,
        fieldStart,
      );
    }
    seenIds.add(id);

    const length = Number(lengthText);
    const valueStart = fieldStart + 4;
    const valueEnd = valueStart + length;

    if (valueEnd > end) {
      return fail(
        'TRUNCATED_INPUT',
        `Entrada truncada no campo ${fieldLabel} (posição ${valueStart + 1}): declarados ${length} caracteres, mas restam apenas ${end - valueStart}.`,
        valueStart,
      );
    }

    let children: readonly TlvField[] = [];
    if (options.allowTemplates && isBrCodeTemplateId(id)) {
      const nested = parseLevel(source, valueStart, valueEnd, {
        allowTemplates: false,
        path: fieldPath,
      });
      if (!nested.ok) {
        return nested;
      }
      children = nested.value;
    }

    fields.push({
      id,
      value: source.slice(valueStart, valueEnd),
      offset: fieldStart,
      children,
    });
    offset = valueEnd;
  }

  return ok(fields);
}

/** Monta o trecho " no campo 26" para mensagens de erro dentro de templates. */
function inField(path: readonly string[]): string {
  return path.length > 0 ? ` no campo ${path.join('.')}` : '';
}
