import { describe, expect, it } from 'vitest';
import { crc16CcittFalse, crc16Hex } from '../../src/core';

describe('crc16CcittFalse', () => {
  it('retorna 0x29B1 para "123456789" (vetor de verificação do CRC-16/CCITT-FALSE)', () => {
    expect(crc16CcittFalse('123456789')).toBe(0x29b1);
    expect(crc16Hex('123456789')).toBe('29B1');
  });

  it('retorna o valor inicial 0xFFFF para entrada vazia', () => {
    expect(crc16CcittFalse('')).toBe(0xffff);
    expect(crc16Hex('')).toBe('FFFF');
  });

  it('confere outros vetores conhecidos', () => {
    expect(crc16Hex('A')).toBe('B915');
    expect(crc16Hex('hello')).toBe('D26E');
  });

  it('codifica a entrada em UTF-8 antes de calcular', () => {
    // "é" em UTF-8 é C3 A9; o CRC sobre esses dois bytes é 0x7ACB.
    expect(crc16Hex('é')).toBe('7ACB');
  });

  it('formata o resultado em 4 dígitos hexadecimais maiúsculos, com zero à esquerda', () => {
    expect(crc16Hex('11')).toBe('0DD9');
  });
});
