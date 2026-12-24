import { describe, expect, it } from 'vitest';
import { crc16Hex, parseBrCode } from '../../src/core';
import type { TlvField } from '../../src/core';

interface FieldShape {
  readonly id: string;
  readonly value: string;
  readonly children: readonly FieldShape[];
}

/** Remove offsets para comparar apenas ID, valor e subcampos. */
function shape(fields: readonly TlvField[]): FieldShape[] {
  return fields.map(({ id, value, children }) => ({ id, value, children: shape(children) }));
}

/**
 * BR Code estático fictício, com CRC 810F calculado de forma independente
 * sobre o payload até "6304" inclusive.
 */
const STATIC_PAYLOAD =
  '00020101021126800014br.gov.bcb.pix0136a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d' +
  '0218Pagamento de teste520400005303986540510.505802BR5912LOJA EXEMPLO6012CIDADE TESTE' +
  '62130509PEDIDO1236304810F';

/** BR Code fictício menor, com CRC 1D3D, também conferido de forma independente. */
const SMALL_PAYLOAD =
  '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000520400005303986' +
  '5802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';

describe('parseBrCode', () => {
  it('faz o parse de um BR Code estático válido, incluindo os subcampos de 26 e 62', () => {
    const result = parseBrCode(STATIC_PAYLOAD);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);

    expect(result.value.raw).toBe(STATIC_PAYLOAD);
    expect(result.value.crc).toBe('810F');
    expect(shape(result.value.fields)).toEqual([
      { id: '00', value: '01', children: [] },
      { id: '01', value: '11', children: [] },
      {
        id: '26',
        value:
          '0014br.gov.bcb.pix' +
          '0136a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d' +
          '0218Pagamento de teste',
        children: [
          { id: '00', value: 'br.gov.bcb.pix', children: [] },
          { id: '01', value: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', children: [] },
          { id: '02', value: 'Pagamento de teste', children: [] },
        ],
      },
      { id: '52', value: '0000', children: [] },
      { id: '53', value: '986', children: [] },
      { id: '54', value: '10.50', children: [] },
      { id: '58', value: 'BR', children: [] },
      { id: '59', value: 'LOJA EXEMPLO', children: [] },
      { id: '60', value: 'CIDADE TESTE', children: [] },
      {
        id: '62',
        value: '0509PEDIDO123',
        children: [{ id: '05', value: 'PEDIDO123', children: [] }],
      },
      { id: '63', value: '810F', children: [] },
    ]);
  });

  it('calcula o CRC sobre todo o payload até "6304" inclusive', () => {
    const covered = STATIC_PAYLOAD.slice(0, -4);

    expect(covered.endsWith('6304')).toBe(true);
    expect(crc16Hex(covered)).toBe('810F');
    // Se "6304" ficasse de fora, o resultado seria outro (060D).
    expect(crc16Hex(covered.slice(0, -4))).not.toBe('810F');
  });

  it('aceita CRC em hexadecimal minúsculo e normaliza para maiúsculo', () => {
    const result = parseBrCode(SMALL_PAYLOAD.slice(0, -4) + '1d3d');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.crc).toBe('1D3D');
  });

  it('acusa CRC incorreto informando o valor recebido e o calculado', () => {
    const wrongCrcPayload = STATIC_PAYLOAD.slice(0, -1) + 'E';
    const result = parseBrCode(wrongCrcPayload);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('CRC_MISMATCH');
    expect(result.error.message).toBe('CRC inválido: informado 810E, calculado 810F.');
    expect(result.error.offset).toBe(STATIC_PAYLOAD.length - 4);
  });

  it('acusa CRC ausente quando o campo 63 não existe', () => {
    const withoutCrc = STATIC_PAYLOAD.slice(0, -8);
    const result = parseBrCode(withoutCrc);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('CRC_MISSING');
    expect(result.error.message).toBe(
      'CRC ausente: o BR Code deve terminar com o campo 63 (CRC16) de tamanho 04.',
    );
    expect(result.error.offset).toBe(withoutCrc.length);
  });

  it('acusa CRC fora de posição quando o campo 63 não é o último', () => {
    const result = parseBrCode('0002016304ABCD5902XY');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('CRC_NOT_LAST');
    expect(result.error.message).toBe(
      'CRC fora de posição: o campo 63 (CRC16) deve ser o último campo do BR Code.',
    );
    expect(result.error.offset).toBe(6);
  });

  it('acusa tamanho inválido do CRC', () => {
    const result = parseBrCode('0002016303123');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('CRC_INVALID_LENGTH');
    expect(result.error.message).toBe(
      'Tamanho inválido no campo 63 (CRC): esperados 4 caracteres, recebido 3.',
    );
    expect(result.error.offset).toBe(6);
  });

  it('acusa tamanho zero no campo 63 como tamanho inválido', () => {
    const result = parseBrCode('0002016300');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('INVALID_LENGTH');
    expect(result.error.message).toContain('campo 63');
  });

  it('acusa CRC com caracteres que não são hexadecimais', () => {
    const result = parseBrCode('0002016304ZZZZ');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('CRC_INVALID_FORMAT');
    expect(result.error.message).toBe(
      'CRC inválido no campo 63: esperados 4 dígitos hexadecimais, recebido "ZZZZ".',
    );
    expect(result.error.offset).toBe(10);
  });

  it('acusa entrada vazia', () => {
    const result = parseBrCode('');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('EMPTY_INPUT');
    expect(result.error.message).toBe('Entrada vazia: informe um BR Code para analisar.');
  });

  it('propaga erros estruturais antes de conferir o CRC', () => {
    const result = parseBrCode('0002015905ABC');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('TRUNCATED_INPUT');
    expect(result.error.message).toBe(
      'Entrada truncada no campo 59 (posição 11): declarados 5 caracteres, mas restam apenas 3.',
    );
  });

  it('propaga erros de subcampo com o caminho do campo', () => {
    const result = parseBrCode('2603ABC');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('TRUNCATED_INPUT');
    expect(result.error.message).toBe(
      'Entrada truncada no campo 26: cabeçalho TLV incompleto na posição 5 (faltam 1 de 4 caracteres).',
    );
  });
});
