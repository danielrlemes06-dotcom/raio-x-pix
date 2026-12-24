import { describe, expect, it } from 'vitest';
import { crc16Hex, decodeStaticPix, generateStaticPix } from '../../src/core';
import type { StaticPixInput } from '../../src/core';

const BASE: StaticPixInput = {
  key: 'chave@exemplo.test',
  name: 'LOJA EXEMPLO',
  city: 'CIDADE TESTE',
  amount: '10.50',
  txid: 'PEDIDO123',
  description: 'Pagamento de teste',
};

function field(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

/** Monta um payload completo e válido (com CRC) a partir dos campos TLV. */
function withCrc(bodyBeforeCrc: string): string {
  const covered = `${bodyBeforeCrc}6304`;
  return covered + crc16Hex(covered);
}

describe('decodeStaticPix', () => {
  it('propaga erros de CRC do parser', () => {
    const generated = generateStaticPix(BASE);
    if (!generated.ok) throw new Error(generated.error.message);

    const corrupted = generated.value.slice(0, -1) + '0';
    const result = decodeStaticPix(corrupted);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('CRC_MISMATCH');
  });

  it('rejeita payload sem template Pix', () => {
    const payload = withCrc(
      field('00', '01') +
        field('58', 'BR') +
        field('59', 'Loja') +
        field('60', 'Cidade') +
        field('62', field('05', '***')),
    );

    const result = decodeStaticPix(payload);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('NOT_STATIC_PIX');
    expect(result.error.message).toBe(
      'Pix estático não encontrado: nenhum template de conta (campos 26–51) com GUI br.gov.bcb.pix.',
    );
  });

  it('rejeita Pix dinâmico, que usa URL de payload em vez de chave', () => {
    const template = field('00', 'br.gov.bcb.pix') + field('25', 'pix.exemplo.test/qr/1234');
    const payload = withCrc(
      field('00', '01') +
        field('26', template) +
        field('58', 'BR') +
        field('59', 'Loja') +
        field('60', 'Cidade') +
        field('62', field('05', '***')),
    );

    const result = decodeStaticPix(payload);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('NOT_STATIC_PIX');
    expect(result.error.message).toContain('Pix dinâmico');
  });

  it('acusa campo obrigatório ausente', () => {
    const pixTemplate = field('26', field('00', 'br.gov.bcb.pix') + field('01', 'a'));
    const withoutKey = field('26', field('00', 'br.gov.bcb.pix'));
    const requiredFields = {
      name: field('59', 'Loja'),
      city: field('60', 'Cidade'),
      txid: field('62', field('05', '***')),
    };
    const prefix = field('00', '01');
    const suffix = field('58', 'BR');

    const cases: Array<{ payload: string; message: string }> = [
      {
        payload: withCrc(prefix + withoutKey + suffix + Object.values(requiredFields).join('')),
        message: 'Chave Pix (subcampo 01 do template Pix) não encontrada.',
      },
      {
        payload: withCrc(
          prefix + pixTemplate + suffix + requiredFields.city + requiredFields.txid,
        ),
        message: 'Nome do recebedor (campo 59) não encontrado.',
      },
      {
        payload: withCrc(
          prefix + pixTemplate + suffix + requiredFields.name + requiredFields.txid,
        ),
        message: 'Cidade do recebedor (campo 60) não encontrada.',
      },
      {
        payload: withCrc(
          prefix + pixTemplate + suffix + requiredFields.name + requiredFields.city,
        ),
        message: 'Identificador da transação (campo 62.05) não encontrado.',
      },
    ];

    for (const { payload, message } of cases) {
      const result = decodeStaticPix(payload);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.error.code).toBe('MISSING_FIELD');
      expect(result.error.message).toBe(message);
    }
  });
});
