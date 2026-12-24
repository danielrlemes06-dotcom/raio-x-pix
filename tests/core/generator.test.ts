import { describe, expect, it } from 'vitest';
import { decodeStaticPix, generateStaticPix, parseBrCode } from '../../src/core';
import type { StaticPixError, StaticPixErrorCode, StaticPixInput } from '../../src/core';

const BASE: StaticPixInput = { key: 'a', name: 'Loja', city: 'Cidade' };

/** BR Code fictício completo, com CRC 4734 conferido de forma independente. */
const EXPECTED_FULL =
  '000201010211' +
  '26620014br.gov.bcb.pix' +
  '0118chave@exemplo.test' +
  '0218Pagamento de teste' +
  '52040000' +
  '5303986' +
  '540510.50' +
  '5802BR' +
  '5912LOJA EXEMPLO' +
  '6012CIDADE TESTE' +
  '62130509PEDIDO123' +
  '63044734';

/** BR Code mínimo (sem valor e sem descrição, txid padrão), com CRC C197. */
const EXPECTED_MINIMAL =
  '000201010211' +
  '26230014br.gov.bcb.pix0101a' +
  '52040000' +
  '5303986' +
  '5802BR' +
  '5904Loja' +
  '6006Cidade' +
  '62070503***' +
  '6304C197';

function generateOk(input: StaticPixInput): string {
  const result = generateStaticPix(input);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function expectError(input: StaticPixInput, code: StaticPixErrorCode): StaticPixError {
  const result = generateStaticPix(input);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('Esperava erro, mas o payload foi gerado.');
  expect(result.error.code).toBe(code);
  return result.error;
}

describe('generateStaticPix', () => {
  it('gera o BR Code estático completo com a estrutura e o CRC esperados', () => {
    const payload = generateOk({
      key: 'chave@exemplo.test',
      name: 'LOJA EXEMPLO',
      city: 'CIDADE TESTE',
      amount: '10.50',
      txid: 'PEDIDO123',
      description: 'Pagamento de teste',
    });

    expect(payload).toBe(EXPECTED_FULL);

    const parsed = parseBrCode(payload);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.crc).toBe('4734');
  });

  it('omite valor e descrição e usa "***" como identificador padrão', () => {
    const payload = generateOk(BASE);

    expect(payload).toBe(EXPECTED_MINIMAL);
    expect(decodeStaticPix(payload)).toEqual({
      ok: true,
      value: {
        key: 'a',
        name: 'Loja',
        city: 'Cidade',
        amount: null,
        txid: '***',
        description: null,
      },
    });
  });

  it('trata valor, descrição e identificador vazios como ausentes', () => {
    const payload = generateOk({ ...BASE, amount: '   ', description: '   ', txid: '***' });

    expect(payload).toBe(EXPECTED_MINIMAL);
  });

  it('gera e decodifica devolvendo os mesmos dados', () => {
    const input: StaticPixInput = {
      key: 'chave@exemplo.test',
      name: 'LOJA EXEMPLO',
      city: 'CIDADE TESTE',
      amount: '10.50',
      txid: 'PEDIDO123',
      description: 'Pagamento de teste',
    };

    const payload = generateOk(input);
    const decoded = decodeStaticPix(payload);

    expect(decoded).toEqual({
      ok: true,
      value: {
        key: input.key,
        name: input.name,
        city: input.city,
        amount: '10.50',
        txid: 'PEDIDO123',
        description: 'Pagamento de teste',
      },
    });
  });

  it('remove acentos, apara espaços e normaliza valor com vírgula no roundtrip', () => {
    const payload = generateOk({
      key: 'chave@exemplo.test',
      name: '  João da Silva  ',
      city: ' São Paulo ',
      amount: '10,5',
      txid: 'café',
      description: 'Café com pão',
    });

    expect(payload).toMatch(/^[\x20-\x7e]+$/);
    expect(payload).toContain('5913Joao da Silva');
    expect(payload).toContain('6009Sao Paulo');
    expect(payload).toContain('540510.50');
    expect(payload).toContain('62080504cafe');

    expect(decodeStaticPix(payload)).toEqual({
      ok: true,
      value: {
        key: 'chave@exemplo.test',
        name: 'Joao da Silva',
        city: 'Sao Paulo',
        amount: '10.50',
        txid: 'cafe',
        description: 'Cafe com pao',
      },
    });
  });

  it.each([
    ['10', '10.00'],
    ['10,5', '10.50'],
    ['10.50', '10.50'],
    ['0010,50', '10.50'],
    ['0,01', '0.01'],
    ['9999999999.99', '9999999999.99'],
  ])('normaliza o valor %s para %s', (amount, expected) => {
    const payload = generateOk({ ...BASE, amount });
    const decoded = decodeStaticPix(payload);

    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.value.amount).toBe(expected);
  });

  it.each([
    ['abc', 'Valor inválido'],
    ['10,555', 'Valor inválido'],
    ['10.', 'Valor inválido'],
    [',50', 'Valor inválido'],
    ['-1', 'Valor inválido'],
    ['1.234,56', 'Valor inválido'],
    ['R$ 10,00', 'Valor inválido'],
    ['0', 'maior que zero'],
    ['0,00', 'maior que zero'],
    ['000.0', 'maior que zero'],
    ['10000000000', 'Valor muito alto'],
    ['10000000000.00', 'Valor muito alto'],
  ])('rejeita o valor inválido %j', (amount, fragment) => {
    const error = expectError({ ...BASE, amount }, 'INVALID_AMOUNT');

    expect(error.message).toContain(fragment);
  });

  it('aceita nome com 25 caracteres e rejeita 26', () => {
    const payload = generateOk({ ...BASE, name: 'N'.repeat(25) });
    const decoded = decodeStaticPix(payload);
    expect(decoded.ok && decoded.value.name).toBe('N'.repeat(25));

    const error = expectError({ ...BASE, name: 'N'.repeat(26) }, 'INVALID_NAME');
    expect(error.message).toBe(
      'Nome do recebedor muito longo: máximo de 25 caracteres (atual: 26).',
    );
  });

  it('aceita cidade com 15 caracteres e rejeita 16', () => {
    const payload = generateOk({ ...BASE, city: 'C'.repeat(15) });
    const decoded = decodeStaticPix(payload);
    expect(decoded.ok && decoded.value.city).toBe('C'.repeat(15));

    const error = expectError({ ...BASE, city: 'C'.repeat(16) }, 'INVALID_CITY');
    expect(error.message).toBe(
      'Cidade do recebedor muito longa: máximo de 15 caracteres (atual: 16).',
    );
  });

  it('aceita identificador com 25 caracteres e rejeita 26', () => {
    const payload = generateOk({ ...BASE, txid: 'A'.repeat(25) });
    const decoded = decodeStaticPix(payload);
    expect(decoded.ok && decoded.value.txid).toBe('A'.repeat(25));

    const error = expectError({ ...BASE, txid: 'A'.repeat(26) }, 'INVALID_TXID');
    expect(error.message).toBe(
      'Identificador muito longo: máximo de 25 caracteres (atual: 26).',
    );
  });

  it('rejeita identificador com símbolos ou espaços', () => {
    expect(expectError({ ...BASE, txid: 'pedido-1' }, 'INVALID_TXID').message).toBe(
      'Identificador inválido: use apenas letras e números (sem espaços ou símbolos).',
    );
    expectError({ ...BASE, txid: 'pedido 1' }, 'INVALID_TXID');
    expectError({ ...BASE, txid: '***!' }, 'INVALID_TXID');
  });

  it('aceita descrição com 72 caracteres quando o campo 26 cabe em 99', () => {
    const payload = generateOk({ ...BASE, description: 'D'.repeat(72) });

    expect(payload).toContain('2699');
    const decoded = decodeStaticPix(payload);
    expect(decoded.ok && decoded.value.description).toBe('D'.repeat(72));
  });

  it('rejeita descrição com 73 caracteres', () => {
    const error = expectError({ ...BASE, description: 'D'.repeat(73) }, 'INVALID_DESCRIPTION');

    expect(error.message).toBe('Descrição muito longa: máximo de 72 caracteres (atual: 73).');
  });

  it('aceita chave com 77 caracteres e rejeita 78', () => {
    const payload = generateOk({ ...BASE, key: 'k'.repeat(77) });

    expect(payload).toContain('2699');
    const decoded = decodeStaticPix(payload);
    expect(decoded.ok && decoded.value.key).toBe('k'.repeat(77));

    const error = expectError({ ...BASE, key: 'k'.repeat(78) }, 'INVALID_KEY');
    expect(error.message).toBe('Chave Pix muito longa: máximo de 77 caracteres (atual: 78).');
  });

  it('rejeita chave vazia, com espaços ou com caracteres não ASCII', () => {
    expect(expectError({ ...BASE, key: '   ' }, 'INVALID_KEY').message).toBe(
      'Chave Pix obrigatória.',
    );
    expect(expectError({ ...BASE, key: 'chave pix' }, 'INVALID_KEY').message).toBe(
      'Chave Pix inválida: use apenas caracteres ASCII visíveis, sem espaços.',
    );
    expectError({ ...BASE, key: 'joão@exemplo.test' }, 'INVALID_KEY');
  });

  it('rejeita nome e cidade vazios', () => {
    expect(expectError({ ...BASE, name: '   ' }, 'INVALID_NAME').message).toBe(
      'Nome do recebedor obrigatório.',
    );
    expect(expectError({ ...BASE, city: '   ' }, 'INVALID_CITY').message).toBe(
      'Cidade do recebedor obrigatória.',
    );
  });

  it('rejeita caracteres não suportados após a remoção de acentos', () => {
    expect(expectError({ ...BASE, name: 'Loja 😀' }, 'INVALID_NAME').message).toBe(
      'Nome do recebedor contém caracteres não suportados.',
    );
    expect(expectError({ ...BASE, city: 'Cidade\nTeste' }, 'INVALID_CITY').message).toBe(
      'Cidade do recebedor contém caracteres não suportados.',
    );
    expect(expectError({ ...BASE, description: 'Pix 😀' }, 'INVALID_DESCRIPTION').message).toBe(
      'Descrição contém caracteres não suportados.',
    );
  });

  it('rejeita quando o conteúdo do campo 26 passa de 99 caracteres', () => {
    const withLongKey = expectError(
      { ...BASE, key: 'k'.repeat(77), description: 'x' },
      'FIELD_26_TOO_LONG',
    );
    expect(withLongKey.message).toBe(
      'Conteúdo do campo 26 (dados do Pix) excede o limite de 99 caracteres (atual: 104). Reduza a chave ou a descrição.',
    );

    // 26 + 50 (chave) + 23 (descrição) = 99: no limite.
    const atLimit = generateOk({
      ...BASE,
      key: 'k'.repeat(50),
      description: 'd'.repeat(23),
    });
    expect(atLimit).toContain('2699');

    // 26 + 50 (chave) + 24 (descrição) = 100: excede.
    const overLimit = expectError(
      { ...BASE, key: 'k'.repeat(50), description: 'd'.repeat(24) },
      'FIELD_26_TOO_LONG',
    );
    expect(overLimit.message).toBe(
      'Conteúdo do campo 26 (dados do Pix) excede o limite de 99 caracteres (atual: 100). Reduza a chave ou a descrição.',
    );
  });

  it('inclui o valor e a descrição nos campos 54 e 26.02', () => {
    const payload = generateOk({ ...BASE, amount: '0,01', description: 'Teste' });

    expect(payload).toContain('54040.01');
    expect(payload).toContain('0205Teste');
  });
});
