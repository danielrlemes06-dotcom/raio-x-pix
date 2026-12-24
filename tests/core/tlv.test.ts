import { describe, expect, it } from 'vitest';
import { parseTlv } from '../../src/core';
import type { TlvField } from '../../src/core';

interface FieldShape {
  readonly id: string;
  readonly value: string;
  readonly children: readonly FieldShape[];
}

/** Remove offsets para comparar apenas a estrutura dos campos. */
function shape(fields: readonly TlvField[]): FieldShape[] {
  return fields.map(({ id, value, children }) => ({ id, value, children: shape(children) }));
}

function field(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

describe('parseTlv', () => {
  it('lê campos simples com ID, tamanho e valor e preserva os offsets', () => {
    const result = parseTlv('0002015204000053039865802BR');

    expect(result).toEqual({
      ok: true,
      value: [
        { id: '00', value: '01', offset: 0, children: [] },
        { id: '52', value: '0000', offset: 6, children: [] },
        { id: '53', value: '986', offset: 14, children: [] },
        { id: '58', value: 'BR', offset: 21, children: [] },
      ],
    });
  });

  it('lê os subcampos dos IDs 26 a 51 e do 62', () => {
    const result = parseTlv(
      field('26', field('00', 'br.gov.bcb.pix') + field('01', 'chave@exemplo.test')) +
        field('27', field('00', 'OUTRO')) +
        field('51', field('00', 'LIMITE')) +
        field('62', field('05', '***') + field('01', '123456789')),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);

    expect(shape(result.value)).toEqual([
      {
        id: '26',
        value: field('00', 'br.gov.bcb.pix') + field('01', 'chave@exemplo.test'),
        children: [
          { id: '00', value: 'br.gov.bcb.pix', children: [] },
          { id: '01', value: 'chave@exemplo.test', children: [] },
        ],
      },
      {
        id: '27',
        value: field('00', 'OUTRO'),
        children: [{ id: '00', value: 'OUTRO', children: [] }],
      },
      {
        id: '51',
        value: field('00', 'LIMITE'),
        children: [{ id: '00', value: 'LIMITE', children: [] }],
      },
      {
        id: '62',
        value: field('05', '***') + field('01', '123456789'),
        children: [
          { id: '05', value: '***', children: [] },
          { id: '01', value: '123456789', children: [] },
        ],
      },
    ]);
  });

  it('interpreta subcampos somente nos limites 26–51 e 62', () => {
    const result = parseTlv(
      field('25', field('00', 'A')) +
        field('26', field('00', 'A')) +
        field('27', field('00', 'A')) +
        field('50', field('00', 'A')) +
        field('51', field('00', 'A')) +
        field('52', field('00', 'A')) +
        field('62', field('00', 'A')),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);

    const withChildren = result.value.filter((item) => item.children.length > 0).map((item) => item.id);
    expect(withChildren).toEqual(['26', '27', '50', '51', '62']);
  });

  it('não interpreta subcampos de subcampos', () => {
    // O subcampo 62 dentro do template 62 é um valor opaco, não outro template.
    const result = parseTlv(field('62', field('62', 'ABC')));

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);

    expect(shape(result.value)).toEqual([
      {
        id: '62',
        value: '6203ABC',
        children: [{ id: '62', value: 'ABC', children: [] }],
      },
    ]);
  });

  it('rejeita entrada vazia', () => {
    const result = parseTlv('');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('EMPTY_INPUT');
    expect(result.error.message).toBe('Entrada vazia: informe um BR Code para analisar.');
    expect(result.error.offset).toBe(0);
  });

  it('rejeita ID com caracteres não numéricos', () => {
    const result = parseTlv('0A0201');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('INVALID_ID');
    expect(result.error.message).toBe(
      'ID TLV inválido na posição 1: esperados 2 dígitos, recebido "0A".',
    );
    expect(result.error.offset).toBe(0);
  });

  it('rejeita tamanho não numérico', () => {
    const result = parseTlv('00AB01');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('INVALID_LENGTH');
    expect(result.error.message).toBe(
      'Tamanho inválido no campo 00 (posição 3): esperados 2 dígitos de 01 a 99, recebido "AB".',
    );
    expect(result.error.offset).toBe(2);
  });

  it('rejeita tamanho zero', () => {
    const result = parseTlv('0000');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('INVALID_LENGTH');
    expect(result.error.message).toBe(
      'Tamanho inválido no campo 00 (posição 3): esperados 2 dígitos de 01 a 99, recebido "00".',
    );
  });

  it('rejeita cabeçalho TLV incompleto no fim da entrada', () => {
    const result = parseTlv('0002015');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('TRUNCATED_INPUT');
    expect(result.error.message).toBe(
      'Entrada truncada: cabeçalho TLV incompleto na posição 7 (faltam 3 de 4 caracteres).',
    );
    expect(result.error.offset).toBe(6);
  });

  it('rejeita valor menor que o tamanho declarado', () => {
    const result = parseTlv('5905ABC');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('TRUNCATED_INPUT');
    expect(result.error.message).toBe(
      'Entrada truncada no campo 59 (posição 5): declarados 5 caracteres, mas restam apenas 3.',
    );
    expect(result.error.offset).toBe(4);
  });

  it('rejeita subcampos truncados e informa o caminho do campo', () => {
    const result = parseTlv(field('26', '0004A'));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('TRUNCATED_INPUT');
    expect(result.error.message).toBe(
      'Entrada truncada no campo 26.00 (posição 9): declarados 4 caracteres, mas restam apenas 1.',
    );
    expect(result.error.offset).toBe(8);
  });

  it('rejeita cabeçalho incompleto dentro de um template', () => {
    const result = parseTlv(field('26', 'ABC'));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('TRUNCATED_INPUT');
    expect(result.error.message).toBe(
      'Entrada truncada no campo 26: cabeçalho TLV incompleto na posição 5 (faltam 1 de 4 caracteres).',
    );
    expect(result.error.offset).toBe(4);
  });

  it('rejeita tamanho inválido em subcampo e informa o caminho do campo', () => {
    const result = parseTlv(field('26', '00ZZ01'));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('INVALID_LENGTH');
    expect(result.error.message).toBe(
      'Tamanho inválido no campo 26.00 (posição 7): esperados 2 dígitos de 01 a 99, recebido "ZZ".',
    );
    expect(result.error.offset).toBe(6);
  });

  it('rejeita ID repetido no mesmo nível', () => {
    const result = parseTlv('000201' + '000201');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DUPLICATE_ID');
    expect(result.error.message).toBe(
      'ID TLV repetido no campo 00: cada ID pode aparecer apenas uma vez no mesmo nível.',
    );
    expect(result.error.offset).toBe(6);
  });

  it('rejeita ID repetido dentro de um template e informa o caminho do campo', () => {
    const result = parseTlv(field('26', field('00', 'A') + field('00', 'B')));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DUPLICATE_ID');
    expect(result.error.message).toBe(
      'ID TLV repetido no campo 26.00: cada ID pode aparecer apenas uma vez no mesmo nível.',
    );
    expect(result.error.offset).toBe(9);
  });
});
