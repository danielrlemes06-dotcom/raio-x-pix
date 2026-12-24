// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeStaticPix, generateStaticPix } from '../../src/core';
import { EXAMPLE_PIX_INPUT } from '../../src/ui/examples';
import { initGenerate } from '../../src/ui/generate';
import { initTabs } from '../../src/ui/tabs';
import { byId, dispatchSubmit, loadIndexHtml } from './fixture';

const { toCanvasMock } = vi.hoisted(() => ({
  toCanvasMock: vi.fn(async (canvas: HTMLCanvasElement, text: string): Promise<void> => {
    canvas.dataset.encoded = text;
  }),
}));

vi.mock('qrcode', () => ({
  toCanvas: toCanvasMock,
}));

function form(): HTMLFormElement {
  return byId('generate-form', HTMLFormElement);
}

function input(id: string): HTMLInputElement {
  return byId(id, HTMLInputElement);
}

function errorBox(): HTMLElement {
  return byId('generate-error', HTMLElement);
}

function output(): HTMLElement {
  return byId('generate-output', HTMLElement);
}

function generatedCode(): HTMLElement {
  return byId('generated-code', HTMLElement);
}

function feedback(): HTMLElement {
  return byId('copy-feedback', HTMLElement);
}

function qrContainer(): HTMLElement {
  return byId('qr-container', HTMLElement);
}

function copyButton(): HTMLButtonElement {
  return byId('copy-code', HTMLButtonElement);
}

function useExample(): void {
  byId('generate-example', HTMLButtonElement).click();
}

function fillRequired(): void {
  input('gen-key').value = 'a';
  input('gen-name').value = 'Loja';
  input('gen-city').value = 'Cidade';
}

function submitForm(): void {
  dispatchSubmit(form());
}

function setClipboard(writeText: (text: string) => Promise<void>): void {
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
}

describe('aba Gerar', () => {
  beforeEach(() => {
    toCanvasMock.mockReset();
    toCanvasMock.mockImplementation(async (canvas: HTMLCanvasElement, text: string) => {
      canvas.dataset.encoded = text;
    });
    loadIndexHtml();
    initTabs();
    initGenerate();
  });

  it('preenche e gera o código a partir do exemplo fictício', async () => {
    useExample();

    expect(input('gen-key').value).toBe(EXAMPLE_PIX_INPUT.key);
    expect(input('gen-name').value).toBe(EXAMPLE_PIX_INPUT.name);
    expect(input('gen-city').value).toBe(EXAMPLE_PIX_INPUT.city);
    expect(input('gen-amount').value).toBe(EXAMPLE_PIX_INPUT.amount);
    expect(input('gen-txid').value).toBe(EXAMPLE_PIX_INPUT.txid);
    expect(input('gen-description').value).toBe(EXAMPLE_PIX_INPUT.description);

    const expected = generateStaticPix(EXAMPLE_PIX_INPUT);
    if (!expected.ok) throw new Error(expected.error.message);

    expect(output().hidden).toBe(false);
    expect(errorBox().hidden).toBe(true);
    expect(generatedCode().textContent).toBe(expected.value);
    expect(generatedCode().textContent).toContain('5912Joao Exemplo');
    expect(generatedCode().textContent).toContain('540510.50');
    expect(copyButton().disabled).toBe(false);

    await vi.waitFor(() => {
      expect(qrContainer().querySelector('canvas')).not.toBeNull();
    });
    const canvas = qrContainer().querySelector('canvas');
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Canvas do QR não encontrado.');
    expect(canvas.dataset.encoded).toBe(expected.value);
    expect(canvas.getAttribute('role')).toBe('img');
    expect(canvas.getAttribute('aria-label')).toBe('QR Code do código Pix gerado');
    expect(toCanvasMock).toHaveBeenCalledTimes(1);
    expect(toCanvasMock.mock.calls[0]?.[0]).toBe(canvas);
    expect(toCanvasMock.mock.calls[0]?.[1]).toBe(expected.value);
  });

  it('gera apenas com os campos obrigatórios e deixa opcionais ausentes', async () => {
    fillRequired();
    submitForm();

    expect(output().hidden).toBe(false);
    const payload = generatedCode().textContent ?? '';
    const decoded = decodeStaticPix(payload);

    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.value).toEqual({
      key: 'a',
      name: 'Loja',
      city: 'Cidade',
      amount: null,
      txid: '***',
      description: null,
    });
    await vi.waitFor(() => {
      expect(qrContainer().querySelector('canvas')).not.toBeNull();
    });
  });

  it('mostra erro de validação, esconde a saída e limpa o QR', async () => {
    fillRequired();
    submitForm();
    await vi.waitFor(() => {
      expect(qrContainer().querySelector('canvas')).not.toBeNull();
    });

    input('gen-key').value = '';
    submitForm();

    expect(errorBox().hidden).toBe(false);
    expect(errorBox().textContent).toBe('Chave Pix obrigatória.');
    expect(output().hidden).toBe(true);
    expect(generatedCode().textContent).toBe('');
    expect(copyButton().disabled).toBe(true);
    expect(feedback().textContent).toBe('');
    expect(qrContainer().querySelector('canvas')).toBeNull();

    input('gen-key').value = 'chave@exemplo.test';
    submitForm();

    expect(errorBox().hidden).toBe(true);
    expect(output().hidden).toBe(false);
  });

  it('copia o código gerado e informa o resultado', async () => {
    const writeText = vi.fn(async () => undefined);
    setClipboard(writeText);
    useExample();
    const payload = generatedCode().textContent ?? '';

    expect(copyButton().disabled).toBe(false);
    copyButton().click();

    await vi.waitFor(() => {
      expect(feedback().textContent).toBe('Código copiado para a área de transferência.');
    });
    expect(writeText).toHaveBeenCalledWith(payload);
  });

  it('avisa para copiar manualmente quando a área de transferência falha', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('permissão negada');
    });
    setClipboard(writeText);
    useExample();

    copyButton().click();

    await vi.waitFor(() => {
      expect(feedback().textContent).toBe(
        'Não foi possível copiar automaticamente. Selecione o código acima e copie manualmente.',
      );
    });
  });

  it('mantém o código visível se o QR Code não puder ser desenhado', async () => {
    toCanvasMock.mockRejectedValueOnce(new Error('canvas indisponível'));
    useExample();

    await vi.waitFor(() => {
      expect(qrContainer().querySelector('.qr-error')).not.toBeNull();
    });
    expect(qrContainer().textContent).toContain('Não foi possível desenhar o QR Code');
    expect(generatedCode().textContent).not.toBe('');
    expect(output().hidden).toBe(false);
    expect(copyButton().disabled).toBe(false);
  });
});
