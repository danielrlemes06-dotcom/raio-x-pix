import { describe, expect, it } from 'vitest';
import { explainTlvField } from '../../src/core';

describe('explainTlvField', () => {
  it('explica campos de primeiro nível conhecidos', () => {
    const field = explainTlvField('54');

    expect(field.path).toBe('54');
    expect(field.title).toBe('Valor da cobrança');
    expect(field.description).toContain('10.50');
  });

  it('explica o cabeçalho e o CRC com o aviso de segurança', () => {
    expect(explainTlvField('00').title).toBe('Indicador do formato do payload');
    const initiation = explainTlvField('01');
    expect(initiation.description).toContain('11');
    expect(initiation.description).toContain('12');

    const template = explainTlvField('26');
    expect(template.title).toBe('Informações da conta Pix (template 26)');
    expect(template.description).toContain('br.gov.bcb.pix');

    const crc = explainTlvField('63');
    expect(crc.title).toBe('CRC16 do código');
    expect(crc.description).toContain('não provam que o pagamento é seguro');
  });

  it('explica os subcampos do template Pix', () => {
    expect(explainTlvField('26.00').title).toBe('Identificador do arranjo (GUI)');
    expect(explainTlvField('26.01').title).toBe('Chave Pix do recebedor');
    expect(explainTlvField('26.02').title).toBe('Descrição da cobrança');

    const url = explainTlvField('26.25');
    expect(url.title).toBe('URL do Pix dinâmico');
    expect(url.description).toContain('não a acessa');
  });

  it('usa fallback em subcampos de outros templates de conta', () => {
    const otherTemplateChild = explainTlvField('31.01');
    expect(otherTemplateChild.title).toBe('Subcampo 31.01');
    expect(otherTemplateChild.description).toContain('não mapeado');
  });

  it('explica o txid no template 62 e usa fallback para outros subcampos', () => {
    const txid = explainTlvField('62.05');
    expect(txid.title).toBe('Identificador da transação (txid)');
    expect(txid.description).toContain('***');

    const unknownChild = explainTlvField('62.09');
    expect(unknownChild.title).toBe('Subcampo 62.09');
    expect(unknownChild.description).toContain('não mapeado');
  });

  it('explica templates de conta fora do Pix e campos desconhecidos sem inventar significado', () => {
    const otherTemplate = explainTlvField('30');
    expect(otherTemplate.title).toBe('Informações de conta de pagamento (template 30)');

    const unknownRoot = explainTlvField('77');
    expect(unknownRoot.title).toBe('Campo 77');
    expect(unknownRoot.description).toContain('não é usado para interpretar o Pix estático');

    const tooDeep = explainTlvField('26.01.02');
    expect(tooDeep.title).toBe('Campo 26.01.02');
    expect(tooDeep.description).toContain('não mapeado');
  });

  it('normaliza espaços ao redor do caminho', () => {
    const explanation = explainTlvField('  26.01  ');

    expect(explanation.path).toBe('26.01');
    expect(explanation.title).toBe('Chave Pix do recebedor');
  });
});
