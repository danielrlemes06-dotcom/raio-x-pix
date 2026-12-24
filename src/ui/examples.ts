import type { StaticPixInput } from '../core';

/** Dados fictícios usados pelo botão "Usar exemplo" nas duas abas. */
export const EXAMPLE_PIX_INPUT = {
  key: 'chave@exemplo.test',
  name: 'João Exemplo',
  city: 'Cidade Teste',
  amount: '10,50',
  txid: 'PEDIDO123',
  description: 'Pagamento de teste',
} as const satisfies StaticPixInput;
