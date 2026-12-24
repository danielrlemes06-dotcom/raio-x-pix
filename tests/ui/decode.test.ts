// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crc16Hex, generateStaticPix } from '../../src/core';
import { initDecode } from '../../src/ui/decode';
import { initTabs } from '../../src/ui/tabs';
import { byId, dispatchSubmit, loadIndexHtml } from './fixture';

function field(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

function withCrc(bodyBeforeCrc: string): string {
  const covered = `${bodyBeforeCrc}6304`;
  return covered + crc16Hex(covered);
}

function decodeInput(): HTMLTextAreaElement {
  return byId('decode-input', HTMLTextAreaElement);
}

function decodeForm(): HTMLFormElement {
  return byId('decode-form', HTMLFormElement);
}

function decodeOutput(): HTMLElement {
  return byId('decode-output', HTMLElement);
}

function explanation(): HTMLElement {
  return byId('decode-explanation', HTMLElement);
}

function analyzeExample(): string {
  byId('decode-example', HTMLButtonElement).click();
  return decodeInput().value;
}

function submitCode(code: string): void {
  decodeInput().value = code;
  dispatchSubmit(decodeForm());
}

function segments(): HTMLSpanElement[] {
  return Array.from(decodeOutput().querySelectorAll<HTMLSpanElement>('.tlv-segment'));
}

function segment(path: string): HTMLSpanElement {
  const found = segments().find((item) => item.dataset.path === path);
  if (!found) throw new Error(`Trecho do campo ${path} não encontrado.`);
  return found;
}

describe('aba Decodificar', () => {
  beforeEach(() => {
    loadIndexHtml();
    initTabs();
    initDecode();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('mostra o exemplo com CRC válido, aviso de segurança e todos os campos coloridos', () => {
    const payload = analyzeExample();

    expect(payload).not.toBe('');
    const status = decodeOutput().querySelector<HTMLElement>('[data-crc-status="valid"]');
    expect(status).not.toBeNull();
    expect(status?.textContent).toContain('CRC confere');
    expect(status?.textContent).toContain('não garante que o pagamento é seguro');
    expect(status?.textContent).toContain('Confira sempre o recebedor');

    const rendered = segments();
    expect(rendered.length).toBe(15);
    for (const item of rendered) {
      expect(item.className).toMatch(/tlv-color-\d+/);
      expect(item.getAttribute('role')).toBe('button');
      expect(item.tabIndex).toBe(0);
    }
    expect(rendered.map((item) => item.textContent ?? '').join('')).toBe(payload);
  });

  it('explica o campo ao tocar e ao usar o teclado', () => {
    analyzeExample();

    segment('26.01').click();
    expect(explanation().querySelector('h3')?.textContent).toBe('Chave Pix do recebedor');
    expect(explanation().querySelector('.explain-path')?.textContent).toBe('Campo 26.01');
    expect(explanation().querySelector('.explain-value code')?.textContent).toBe(
      'chave@exemplo.test',
    );
    expect(segment('26.01').classList.contains('is-selected')).toBe(true);
    expect(segment('26.01').getAttribute('aria-pressed')).toBe('true');
    expect(segment('54').getAttribute('aria-pressed')).toBe('false');

    const valueSegment = segment('54');
    const keyEvent = new KeyboardEvent('keydown', {
      key: ' ',
      bubbles: true,
      cancelable: true,
    });
    valueSegment.dispatchEvent(keyEvent);

    expect(keyEvent.defaultPrevented).toBe(true);
    expect(explanation().querySelector('h3')?.textContent).toBe('Valor da cobrança');
    expect(explanation().querySelector('.explain-value code')?.textContent).toBe('10.50');
    expect(valueSegment.classList.contains('is-selected')).toBe(true);
    expect(segment('26.01').classList.contains('is-selected')).toBe(false);

    segment('26').click();
    expect(explanation().querySelector('h3')?.textContent).toBe(
      'Informações da conta Pix (template 26)',
    );
    expect(explanation().querySelector('.explain-children')?.textContent).toContain(
      '00, 01, 02',
    );
    expect(explanation().querySelector('.explain-value')).toBeNull();
  });

  it('mostra CRC inválido e ainda permite explorar os campos', () => {
    const payload = analyzeExample();
    const lastChar = payload.slice(-1);
    const corrupted = payload.slice(0, -1) + (lastChar === '0' ? '1' : '0');

    submitCode(corrupted);

    const status = decodeOutput().querySelector<HTMLElement>('[data-crc-status="invalid"]');
    expect(status).not.toBeNull();
    expect(status?.textContent).toContain('CRC não confere');
    expect(status?.textContent).toContain('CRC inválido');
    expect(segments().length).toBe(15);
    expect(explanation().textContent).toContain('Toque em um trecho colorido');
  });

  it('exibe apenas a URL de um Pix dinâmico, sem criar link nem acessar o endereço', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const url = 'pix.exemplo.test/qr/1234';
    const payload = withCrc(
      field('00', '01') +
        field('01', '12') +
        field('26', field('00', 'br.gov.bcb.pix') + field('25', url)) +
        field('52', '0000') +
        field('53', '986') +
        field('58', 'BR') +
        field('59', 'Loja') +
        field('60', 'Cidade') +
        field('62', field('05', '***')),
    );

    submitCode(payload);

    const card = decodeOutput().querySelector<HTMLElement>('.dynamic-card');
    expect(card).not.toBeNull();
    expect(card?.textContent).toContain('Pix dinâmico');
    expect(card?.querySelector('.dynamic-url')?.textContent).toBe(url);
    expect(card?.querySelector('a')).toBeNull();
    expect(decodeOutput().querySelector('a')).toBeNull();
    expect(decodeOutput().querySelector('[href]')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(decodeOutput().querySelector('[data-crc-status="valid"]')).not.toBeNull();
  });

  it('mostra erro de leitura para entrada vazia e para estrutura truncada', () => {
    dispatchSubmit(decodeForm());

    let status = decodeOutput().querySelector<HTMLElement>('.status-invalid');
    expect(status?.textContent).toContain('Não foi possível ler o código');
    expect(status?.textContent).toContain('Entrada vazia');
    expect(segments().length).toBe(0);
    expect(explanation().textContent).toContain('Os campos aparecerão aqui');

    submitCode('0002015905ABC');

    status = decodeOutput().querySelector<HTMLElement>('.status-invalid');
    expect(status?.textContent).toContain('Entrada truncada');
    expect(decodeOutput().querySelector('.payload-card')).toBeNull();
  });

  it('não interpreta dados do usuário como HTML', () => {
    const maliciousName = '<b>Loja</b>';
    const maliciousDescription = '<img src=x onerror=alert(1)>';
    const generated = generateStaticPix({
      key: 'a',
      name: maliciousName,
      city: 'Cidade',
      description: maliciousDescription,
    });
    if (!generated.ok) throw new Error(generated.error.message);

    submitCode(generated.value);

    expect(decodeOutput().querySelector('b')).toBeNull();
    expect(decodeOutput().querySelector('img')).toBeNull();
    expect(decodeOutput().textContent).toContain('<b>Loja</b>');
    expect(decodeOutput().textContent).toContain('<img src=x onerror=alert(1)>');

    segment('59').click();
    expect(explanation().querySelector('b')).toBeNull();
    expect(explanation().querySelector('.explain-value code')?.textContent).toBe(maliciousName);
  });

  it('avisa quando o BR Code não contém template Pix, mas mantém os campos exploráveis', () => {
    const payload = withCrc(
      field('00', '01') + field('52', '0000') + field('53', '986') + field('58', 'BR'),
    );

    submitCode(payload);

    expect(decodeOutput().querySelector('.info-card')?.textContent).toContain(
      'Nenhum template Pix encontrado',
    );
    expect(segments().length).toBe(5);
    expect(decodeOutput().querySelector('[data-crc-status="valid"]')).not.toBeNull();
  });
});
