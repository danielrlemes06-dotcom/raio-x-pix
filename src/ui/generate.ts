import { generateStaticPix } from '../core';
import type { StaticPixInput } from '../core';
import { copyToClipboard } from './copy';
import { byId } from './dom';
import { EXAMPLE_PIX_INPUT } from './examples';
import { drawQrCode } from './qr';

/** Conecta a aba "Gerar". */
export function initGenerate(): void {
  const form = byId('generate-form', HTMLFormElement);
  const keyInput = byId('gen-key', HTMLInputElement);
  const nameInput = byId('gen-name', HTMLInputElement);
  const cityInput = byId('gen-city', HTMLInputElement);
  const amountInput = byId('gen-amount', HTMLInputElement);
  const txidInput = byId('gen-txid', HTMLInputElement);
  const descriptionInput = byId('gen-description', HTMLInputElement);
  const exampleButton = byId('generate-example', HTMLButtonElement);

  const errorBox = byId('generate-error', HTMLElement);
  const output = byId('generate-output', HTMLElement);
  const codeElement = byId('generated-code', HTMLElement);
  const copyButton = byId('copy-code', HTMLButtonElement);
  const feedback = byId('copy-feedback', HTMLElement);
  const qrContainer = byId('qr-container', HTMLElement);
  const status = byId('generate-status', HTMLElement);

  let currentPayload: string | null = null;
  let qrRequestId = 0;

  const clearError = (): void => {
    errorBox.hidden = true;
    errorBox.textContent = '';
  };

  const showError = (message: string): void => {
    qrRequestId += 1;
    currentPayload = null;
    codeElement.textContent = '';
    qrContainer.replaceChildren();
    feedback.textContent = '';
    copyButton.disabled = true;
    output.hidden = true;
    errorBox.textContent = message;
    errorBox.hidden = false;
    status.textContent = `Não foi possível gerar o código: ${message}`;
  };

  const renderQr = async (payload: string): Promise<void> => {
    const requestId = ++qrRequestId;
    qrContainer.replaceChildren();

    const canvas = document.createElement('canvas');
    canvas.className = 'qr-canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'QR Code do código Pix gerado');

    try {
      await drawQrCode(canvas, payload);
    } catch {
      if (requestId !== qrRequestId) {
        return;
      }
      const message = document.createElement('p');
      message.className = 'qr-error';
      message.textContent =
        'Não foi possível desenhar o QR Code neste navegador. O código acima continua válido para copiar e colar.';
      qrContainer.replaceChildren(message);
      return;
    }

    if (requestId !== qrRequestId) {
      return;
    }
    qrContainer.replaceChildren(canvas);
  };

  const readInput = (): StaticPixInput => ({
    key: keyInput.value,
    name: nameInput.value,
    city: cityInput.value,
    amount: amountInput.value,
    txid: txidInput.value,
    description: descriptionInput.value,
  });

  const generate = (): void => {
    clearError();
    const result = generateStaticPix(readInput());
    if (!result.ok) {
      showError(result.error.message);
      return;
    }

    currentPayload = result.value;
    codeElement.textContent = result.value;
    feedback.textContent = '';
    copyButton.disabled = false;
    output.hidden = false;
    status.textContent = 'Código Pix gerado com sucesso.';
    void renderQr(result.value);
  };

  const copyCurrent = async (): Promise<void> => {
    const payload = currentPayload;
    if (payload === null) {
      return;
    }
    const copied = await copyToClipboard(payload);
    if (currentPayload !== payload) {
      return;
    }
    feedback.textContent = copied
      ? 'Código copiado para a área de transferência.'
      : 'Não foi possível copiar automaticamente. Selecione o código acima e copie manualmente.';
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    generate();
  });

  exampleButton.addEventListener('click', () => {
    keyInput.value = EXAMPLE_PIX_INPUT.key;
    nameInput.value = EXAMPLE_PIX_INPUT.name;
    cityInput.value = EXAMPLE_PIX_INPUT.city;
    amountInput.value = EXAMPLE_PIX_INPUT.amount;
    txidInput.value = EXAMPLE_PIX_INPUT.txid;
    descriptionInput.value = EXAMPLE_PIX_INPUT.description;
    generate();
  });

  copyButton.addEventListener('click', () => {
    void copyCurrent();
  });

  copyButton.disabled = true;
}
