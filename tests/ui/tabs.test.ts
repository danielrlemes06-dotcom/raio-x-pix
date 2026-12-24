// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { initTabs } from '../../src/ui/tabs';
import { byId, loadIndexHtml } from './fixture';

function decodeTab(): HTMLButtonElement {
  return byId('tab-decode', HTMLButtonElement);
}

function generateTab(): HTMLButtonElement {
  return byId('tab-generate', HTMLButtonElement);
}

function decodePanel(): HTMLElement {
  return byId('panel-decode', HTMLElement);
}

function generatePanel(): HTMLElement {
  return byId('panel-generate', HTMLElement);
}

describe('abas da interface', () => {
  beforeEach(() => {
    loadIndexHtml();
    initTabs();
  });

  it('abre na aba Decodificar e mantém a aba Gerar escondida', () => {
    expect(decodeTab().getAttribute('aria-selected')).toBe('true');
    expect(decodeTab().tabIndex).toBe(0);
    expect(generateTab().getAttribute('aria-selected')).toBe('false');
    expect(generateTab().tabIndex).toBe(-1);
    expect(decodePanel().hidden).toBe(false);
    expect(generatePanel().hidden).toBe(true);
  });

  it('troca de aba ao clicar e mostra apenas o painel selecionado', () => {
    generateTab().click();

    expect(generateTab().getAttribute('aria-selected')).toBe('true');
    expect(generateTab().tabIndex).toBe(0);
    expect(decodeTab().getAttribute('aria-selected')).toBe('false');
    expect(generatePanel().hidden).toBe(false);
    expect(decodePanel().hidden).toBe(true);

    decodeTab().click();

    expect(decodeTab().getAttribute('aria-selected')).toBe('true');
    expect(decodePanel().hidden).toBe(false);
    expect(generatePanel().hidden).toBe(true);
  });

  it('navega entre abas com setas, Home e End', () => {
    decodeTab().focus();
    decodeTab().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

    expect(generateTab().getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(generateTab());

    generateTab().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(decodeTab().getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(decodeTab());

    decodeTab().dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(generateTab().getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(generateTab());

    generateTab().dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(decodeTab().getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(decodeTab());
  });
});
