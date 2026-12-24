import { describe, expect, it } from 'vitest';
import { crc16Hex, detectPix, generateStaticPix, inspectBrCode, parseTlv } from '../../src/core';
import type { TlvField } from '../../src/core';

function field(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

function withCrc(bodyBeforeCrc: string): string {
  const covered = `${bodyBeforeCrc}6304`;
  return covered + crc16Hex(covered);
}

function parseFields(body: string): readonly TlvField[] {
  const parsed = parseTlv(body);
  if (!parsed.ok) throw new Error(parsed.error.message);
  return parsed.value;
}

const STATIC_BASE = {
  key: 'chave@exemplo.test',
  name: 'LOJA EXEMPLO',
  city: 'CIDADE TESTE',
  txid: 'PEDIDO123',
};

describe('detectPix', () => {
  it('identifica Pix estático pela chave no subcampo 01', () => {
    const fields = parseFields(
      field('26', field('00', 'br.gov.bcb.pix') + field('01', 'chave@exemplo.test')),
    );

    expect(detectPix(fields)).toEqual({ kind: 'static', key: 'chave@exemplo.test' });
  });

  it('identifica Pix dinâmico pela URL no subcampo 25', () => {
    const fields = parseFields(
      field('26', field('00', 'br.gov.bcb.pix') + field('25', 'pix.exemplo.test/qr/1234')),
    );

    expect(detectPix(fields)).toEqual({ kind: 'dynamic', url: 'pix.exemplo.test/qr/1234' });
  });

  it('dá preferência à URL quando o template tem 25 e 01', () => {
    const fields = parseFields(
      field(
        '26',
        field('00', 'br.gov.bcb.pix') + field('01', 'a') + field('25', 'pix.exemplo.test/qr/1'),
      ),
    );

    expect(detectPix(fields)).toEqual({ kind: 'dynamic', url: 'pix.exemplo.test/qr/1' });
  });

  it('aceita o template Pix em qualquer ID de conta de 26 a 51', () => {
    const fields = parseFields(
      field('42', field('00', 'BR.GOV.BCB.PIX') + field('01', 'a')),
    );

    expect(detectPix(fields)).toEqual({ kind: 'static', key: 'a' });
  });

  it('retorna none sem template Pix, com GUI diferente ou sem chave/URL', () => {
    const noTemplate = parseFields(field('52', '0000'));
    const otherGui = parseFields(
      field('26', field('00', 'outro.arranjo') + field('01', 'a')),
    );
    const emptyTemplate = parseFields(field('26', field('00', 'br.gov.bcb.pix')));
    const outsideRange = parseFields(
      field('25', field('00', 'br.gov.bcb.pix') + field('01', 'a')),
    );

    expect(detectPix(noTemplate)).toEqual({ kind: 'none' });
    expect(detectPix(otherGui)).toEqual({ kind: 'none' });
    expect(detectPix(emptyTemplate)).toEqual({ kind: 'none' });
    expect(detectPix(outsideRange)).toEqual({ kind: 'none' });
  });
});

describe('inspectBrCode', () => {
  it('devolve campos, CRC válido e Pix estático para um código correto', () => {
    const generated = generateStaticPix(STATIC_BASE);
    if (!generated.ok) throw new Error(generated.error.message);

    const result = inspectBrCode(generated.value);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.pix).toEqual({ kind: 'static', key: STATIC_BASE.key });
    expect(result.value.crc.valid).toBe(true);
    if (!result.value.crc.valid) return;
    expect(result.value.crc.informed).toBe(result.value.crc.calculated);
    expect(result.value.fields.map((item) => item.id)).toEqual([
      '00',
      '01',
      '26',
      '52',
      '53',
      '58',
      '59',
      '60',
      '62',
      '63',
    ]);
  });

  it('mantém os campos quando o CRC não confere e informa o erro', () => {
    const generated = generateStaticPix(STATIC_BASE);
    if (!generated.ok) throw new Error(generated.error.message);
    const corrupted = generated.value.slice(0, -1) + '0';

    const result = inspectBrCode(corrupted);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.fields.length).toBeGreaterThan(0);
    expect(result.value.crc.valid).toBe(false);
    if (result.value.crc.valid) return;
    expect(result.value.crc.error.code).toBe('CRC_MISMATCH');
    expect(result.value.crc.error.message).toContain('CRC inválido');
  });

  it('identifica Pix dinâmico em um código com CRC válido', () => {
    const template = field('00', 'br.gov.bcb.pix') + field('25', 'pix.exemplo.test/qr/1234');
    const payload = withCrc(
      field('00', '01') +
        field('01', '12') +
        field('26', template) +
        field('52', '0000') +
        field('53', '986') +
        field('58', 'BR') +
        field('59', 'Loja') +
        field('60', 'Cidade') +
        field('62', field('05', '***')),
    );

    const result = inspectBrCode(payload);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.pix).toEqual({ kind: 'dynamic', url: 'pix.exemplo.test/qr/1234' });
    expect(result.value.crc.valid).toBe(true);
  });

  it('propaga erro de estrutura TLV', () => {
    const result = inspectBrCode('0002015905ABC');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('TRUNCATED_INPUT');
  });
});
