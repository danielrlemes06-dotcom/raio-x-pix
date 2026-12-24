import { isMerchantAccountTemplateId } from './tlv';

export interface FieldExplanation {
  /** Caminho normalizado do campo (ex.: "26", "26.01", "62.05"). */
  readonly path: string;
  /** Nome curto do campo em pt-BR. */
  readonly title: string;
  /** O que o campo significa e o que observar nele. */
  readonly description: string;
}

interface ExplanationText {
  readonly title: string;
  readonly description: string;
}

const ROOT_EXPLANATIONS: Readonly<Record<string, ExplanationText>> = {
  '00': {
    title: 'Indicador do formato do payload',
    description:
      'Diz qual versão do formato está sendo usada. O valor 01 corresponde ao BR Code (padrão EMV QR Code), usado pelo Pix.',
  },
  '01': {
    title: 'Forma de iniciação do pagamento',
    description:
      'Em códigos Pix, 11 indica um Pix estático (o mesmo código pode ser pago várias vezes) e 12 indica um código de uso único ou dinâmico.',
  },
  '26': {
    title: 'Informações da conta Pix (template 26)',
    description:
      'Agrupa os dados de conta do recebedor no Pix: o identificador br.gov.bcb.pix, a chave Pix (ou a URL de um Pix dinâmico) e, opcionalmente, uma descrição.',
  },
  '52': {
    title: 'Categoria do estabelecimento (MCC)',
    description:
      'Código internacional da categoria do recebedor. O valor 0000 indica que a categoria não foi informada.',
  },
  '53': {
    title: 'Moeda da transação',
    description:
      'Código ISO 4217 da moeda. O valor 986 corresponde ao Real brasileiro (BRL).',
  },
  '54': {
    title: 'Valor da cobrança',
    description:
      'Valor em reais, com ponto como separador decimal (ex.: 10.50 significa R$ 10,50). Quando este campo não existe, quem paga escolhe o valor no aplicativo do banco.',
  },
  '58': {
    title: 'País do recebedor',
    description: 'Código ISO 3166-1 de duas letras do país. BR corresponde ao Brasil.',
  },
  '59': {
    title: 'Nome do recebedor',
    description:
      'Nome de quem vai receber o pagamento, exibido para quem paga. No BR Code, tem no máximo 25 caracteres.',
  },
  '60': {
    title: 'Cidade do recebedor',
    description:
      'Cidade de quem vai receber o pagamento, exibida para quem paga. No BR Code, tem no máximo 15 caracteres.',
  },
  '61': {
    title: 'CEP do recebedor',
    description: 'Código postal do recebedor, quando informado pelo recebedor.',
  },
  '62': {
    title: 'Dados adicionais da transação',
    description:
      'Agrupa informações extras da cobrança. No Pix, costuma conter o identificador da transação (txid) no subcampo 05.',
  },
  '63': {
    title: 'CRC16 do código',
    description:
      'Quatro dígitos hexadecimais calculados sobre o código até o cabeçalho 6304. Servem para detectar erros de digitação ou alterações acidentais, mas não provam que o pagamento é seguro.',
  },
  '64': {
    title: 'Informações do recebedor em outro idioma',
    description:
      'Template opcional para exibir os dados do recebedor em outro idioma. Não costuma ser usado em Pix estático.',
  },
};

const PIX_EXPLANATIONS: Readonly<Record<string, ExplanationText>> = {
  '00': {
    title: 'Identificador do arranjo (GUI)',
    description:
      'Identifica o arranjo de pagamento responsável pelos dados de conta. br.gov.bcb.pix indica o Pix, do Banco Central do Brasil.',
  },
  '01': {
    title: 'Chave Pix do recebedor',
    description:
      'Chave que receberá o pagamento (CPF/CNPJ, e-mail, telefone ou chave aleatória). Confira com atenção se ela pertence à pessoa ou empresa que você quer pagar.',
  },
  '02': {
    title: 'Descrição da cobrança',
    description:
      'Informação adicional que o recebedor pode mostrar a quem paga, como o motivo ou o número do pedido. É opcional e tem no máximo 72 caracteres.',
  },
  '25': {
    title: 'URL do Pix dinâmico',
    description:
      'Endereço de um payload de Pix dinâmico, gerado por API, em vez de uma chave Pix. O Raio-X apenas exibe esta URL e não a acessa.',
  },
};

const ADDITIONAL_DATA_EXPLANATIONS: Readonly<Record<string, ExplanationText>> = {
  '05': {
    title: 'Identificador da transação (txid)',
    description:
      'Código usado pelo recebedor para conciliar o pagamento no extrato. O valor *** indica que o recebedor não informou um identificador próprio. Não é a chave Pix nem o valor.',
  },
};

/**
 * Explica o significado de um campo TLV a partir do caminho no BR Code.
 * Campos não mapeados recebem uma explicação genérica, sem inventar regras.
 */
export function explainTlvField(path: string): FieldExplanation {
  const normalized = path.trim();
  const parts = normalized.split('.');
  const rootId = parts[0] ?? '';
  const childId = parts.length === 2 ? parts[1] : undefined;
  const isTooDeep = parts.length > 2;

  if (childId !== undefined && !isTooDeep) {
    const childText = explainChild(rootId, childId);
    if (childText !== undefined) {
      return { path: normalized, ...childText };
    }
  }

  const rootText = !isTooDeep && childId === undefined ? ROOT_EXPLANATIONS[rootId] : undefined;
  if (rootText !== undefined) {
    return { path: normalized, ...rootText };
  }

  if (childId !== undefined && !isTooDeep) {
    return {
      path: normalized,
      title: `Subcampo ${rootId}.${childId}`,
      description:
        'Subcampo não mapeado pelo Raio-X. O valor aparece no código, mas seu significado depende da especificação de quem o emitiu.',
    };
  }

  if (!isTooDeep && isMerchantAccountTemplateId(rootId)) {
    return {
      path: normalized,
      title: `Informações de conta de pagamento (template ${rootId})`,
      description:
        'Campo destinado aos dados de conta de um arranjo de pagamento. No Pix, o template usado é o 26.',
    };
  }

  return {
    path: normalized,
    title: normalized.length > 0 ? `Campo ${normalized}` : 'Campo desconhecido',
    description:
      'Campo TLV não mapeado pelo Raio-X. O valor é exibido como está no código, mas não é usado para interpretar o Pix estático.',
  };
}

function explainChild(rootId: string, childId: string): ExplanationText | undefined {
  if (rootId === '26') {
    return PIX_EXPLANATIONS[childId];
  }
  if (rootId === '62') {
    return ADDITIONAL_DATA_EXPLANATIONS[childId];
  }
  return undefined;
}
