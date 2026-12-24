/**
 * Remove acentos/diacríticos após decomposição NFD, sem alterar o restante do
 * texto. Ex.: "São Paulo" → "Sao Paulo", "Café" → "Cafe".
 */
export function stripDiacritics(input: string): string {
  return input.normalize('NFD').replace(/\p{M}/gu, '');
}

/** Remove acentos e espaços nas extremidades. */
export function normalizeText(input: string): string {
  return stripDiacritics(input).trim();
}
