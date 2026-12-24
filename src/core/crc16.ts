const CRC16_POLYNOMIAL = 0x1021;
const CRC16_INITIAL = 0xffff;

/**
 * Calcula o CRC16-CCITT-FALSE (polinômio 0x1021, inicial 0xFFFF, sem reflexão
 * e sem XOR final) sobre os bytes UTF-8 de `input`.
 *
 * No BR Code, `input` é todo o payload até o cabeçalho "6304" inclusive.
 */
export function crc16CcittFalse(input: string): number {
  let crc = CRC16_INITIAL;

  for (const byte of utf8Bytes(input)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ CRC16_POLYNOMIAL) & 0xffff : (crc << 1) & 0xffff;
    }
  }

  return crc & 0xffff;
}

/** CRC16-CCITT-FALSE em hexadecimal maiúsculo com 4 dígitos (ex.: "29B1"). */
export function crc16Hex(input: string): string {
  return crc16CcittFalse(input).toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Itera sobre os bytes UTF-8 de uma string sem depender de APIs de plataforma,
 * para manter `src/core` puro.
 */
function* utf8Bytes(input: string): Generator<number> {
  for (const character of input) {
    const codePoint = character.codePointAt(0) ?? 0;

    if (codePoint <= 0x7f) {
      yield codePoint;
    } else if (codePoint <= 0x7ff) {
      yield 0xc0 | (codePoint >> 6);
      yield 0x80 | (codePoint & 0x3f);
    } else if (codePoint <= 0xffff) {
      yield 0xe0 | (codePoint >> 12);
      yield 0x80 | ((codePoint >> 6) & 0x3f);
      yield 0x80 | (codePoint & 0x3f);
    } else {
      yield 0xf0 | (codePoint >> 18);
      yield 0x80 | ((codePoint >> 12) & 0x3f);
      yield 0x80 | ((codePoint >> 6) & 0x3f);
      yield 0x80 | (codePoint & 0x3f);
    }
  }
}
