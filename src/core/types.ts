/** Resultado explícito para operações que podem falhar sem lançar exceção. */
export type Result<T, E = BrCodeError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export type BrCodeErrorCode =
  | 'EMPTY_INPUT'
  | 'INVALID_ID'
  | 'INVALID_LENGTH'
  | 'TRUNCATED_INPUT'
  | 'DUPLICATE_ID'
  | 'CRC_MISSING'
  | 'CRC_NOT_LAST'
  | 'CRC_INVALID_LENGTH'
  | 'CRC_INVALID_FORMAT'
  | 'CRC_MISMATCH';

export interface BrCodeError {
  readonly code: BrCodeErrorCode;
  /** Mensagem em português, pronta para exibição. */
  readonly message: string;
  /** Posição (0-based) no payload onde o problema foi identificado. */
  readonly offset: number;
}

export interface TlvField {
  /** ID TLV com 2 dígitos ("00" a "99"). */
  readonly id: string;
  /** Valor do campo, sem o ID e o tamanho. */
  readonly value: string;
  /** Posição (0-based) do ID no payload original. */
  readonly offset: number;
  /**
   * Subcampos TLV dos templates 26–51 e 62 no nível raiz.
   * Vazio nos demais campos e nos subcampos.
   */
  readonly children: readonly TlvField[];
}

export interface ParsedBrCode {
  readonly raw: string;
  readonly fields: readonly TlvField[];
  /** CRC informado no campo 63, normalizado em hexadecimal maiúsculo. */
  readonly crc: string;
}

/**
 * Situação do CRC de um BR Code. Quando inválido, o erro é o mesmo que
 * `parseBrCode` retornaria, com código, mensagem em pt-BR e posição.
 */
export type BrCodeCrcStatus =
  | {
      readonly valid: true;
      /** CRC informado no campo 63, em maiúsculas. */
      readonly informed: string;
      /** CRC recalculado pelo Raio-X, em maiúsculas. */
      readonly calculated: string;
    }
  | { readonly valid: false; readonly error: BrCodeError };

/** Tipo de Pix identificado em um BR Code. */
export type BrCodePixInfo =
  | { readonly kind: 'static'; readonly key: string }
  | { readonly kind: 'dynamic'; readonly url: string }
  | { readonly kind: 'none' };

/**
 * Inspeção tolerante a CRC inválido: devolve a árvore TLV sempre que a
 * estrutura estiver correta, junto com o resultado do CRC e o tipo de Pix.
 */
export interface BrCodeInspection {
  readonly fields: readonly TlvField[];
  readonly crc: BrCodeCrcStatus;
  readonly pix: BrCodePixInfo;
}

export type StaticPixErrorCode =
  | 'INVALID_KEY'
  | 'INVALID_NAME'
  | 'INVALID_CITY'
  | 'INVALID_AMOUNT'
  | 'INVALID_TXID'
  | 'INVALID_DESCRIPTION'
  | 'FIELD_26_TOO_LONG';

export interface StaticPixError {
  readonly code: StaticPixErrorCode;
  /** Mensagem em português, pronta para exibição. */
  readonly message: string;
}

export interface StaticPixInput {
  /** Chave Pix (até 77 caracteres ASCII visíveis, sem espaços). */
  readonly key: string;
  /** Nome do recebedor (até 25 caracteres após remover acentos). */
  readonly name: string;
  /** Cidade do recebedor (até 15 caracteres após remover acentos). */
  readonly city: string;
  /** Valor opcional, com até duas casas decimais (ex.: "10,50" ou "10.50"). */
  readonly amount?: string | undefined;
  /** Identificador da transação (até 25 letras/números). Padrão: "***". */
  readonly txid?: string | undefined;
  /** Descrição opcional (até 72 caracteres; também limitada pelo campo 26). */
  readonly description?: string | undefined;
}

export interface StaticPixData {
  readonly key: string;
  readonly name: string;
  readonly city: string;
  /** Valor normalizado com duas casas decimais (ex.: "10.50"), ou null. */
  readonly amount: string | null;
  /** Identificador da transação; "***" quando não informado. */
  readonly txid: string;
  readonly description: string | null;
}

export type StaticPixDecodeErrorCode = 'NOT_STATIC_PIX' | 'MISSING_FIELD';

export interface StaticPixDecodeError {
  readonly code: StaticPixDecodeErrorCode;
  readonly message: string;
}
