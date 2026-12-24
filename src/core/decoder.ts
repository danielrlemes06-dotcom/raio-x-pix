import { parseBrCode } from './brcode';
import { isMerchantAccountTemplateId } from './tlv';
import type {
  BrCodeError,
  Result,
  StaticPixData,
  StaticPixDecodeError,
  TlvField,
} from './types';

const PIX_GUI = 'br.gov.bcb.pix';

function decodeFail(
  code: StaticPixDecodeError['code'],
  message: string,
): Result<StaticPixData, BrCodeError | StaticPixDecodeError> {
  return { ok: false, error: { code, message } };
}

/**
 * Decodifica um BR Code de Pix estático e devolve os dados de negócio
 * (chave, nome, cidade, valor, identificador e descrição).
 *
 * Valida a estrutura TLV e o CRC com `parseBrCode`. Retorna erro se o payload
 * não tiver um template Pix (26–51) com GUI br.gov.bcb.pix e chave (01), ou
 * se faltarem nome (59), cidade (60) ou identificador (62.05).
 */
export function decodeStaticPix(
  payload: string,
): Result<StaticPixData, BrCodeError | StaticPixDecodeError> {
  const parsed = parseBrCode(payload);
  if (!parsed.ok) {
    return parsed;
  }

  const fields = parsed.value.fields;
  const pixTemplate = fields.find(
    (field) =>
      isMerchantAccountTemplateId(field.id) &&
      childValue(field, '00')?.toLowerCase() === PIX_GUI,
  );

  if (!pixTemplate) {
    return decodeFail(
      'NOT_STATIC_PIX',
      'Pix estático não encontrado: nenhum template de conta (campos 26–51) com GUI br.gov.bcb.pix.',
    );
  }

  const key = childValue(pixTemplate, '01');
  if (key === undefined) {
    if (childValue(pixTemplate, '25') !== undefined) {
      return decodeFail(
        'NOT_STATIC_PIX',
        'Este BR Code é um Pix dinâmico (URL de payload no subcampo 25), não um Pix estático com chave.',
      );
    }
    return decodeFail('MISSING_FIELD', 'Chave Pix (subcampo 01 do template Pix) não encontrada.');
  }

  const name = findField(fields, '59')?.value;
  if (name === undefined) {
    return decodeFail('MISSING_FIELD', 'Nome do recebedor (campo 59) não encontrado.');
  }

  const city = findField(fields, '60')?.value;
  if (city === undefined) {
    return decodeFail('MISSING_FIELD', 'Cidade do recebedor (campo 60) não encontrada.');
  }

  const txid = childValue(findField(fields, '62'), '05');
  if (txid === undefined) {
    return decodeFail('MISSING_FIELD', 'Identificador da transação (campo 62.05) não encontrado.');
  }

  return {
    ok: true,
    value: {
      key,
      name,
      city,
      amount: findField(fields, '54')?.value ?? null,
      txid,
      description: childValue(pixTemplate, '02') ?? null,
    },
  };
}

function findField(fields: readonly TlvField[], id: string): TlvField | undefined {
  return fields.find((field) => field.id === id);
}

function childValue(field: TlvField | undefined, id: string): string | undefined {
  return field?.children.find((child) => child.id === id)?.value;
}
