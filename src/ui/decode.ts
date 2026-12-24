import { explainTlvField, generateStaticPix, inspectBrCode } from '../core';
import type { BrCodeCrcStatus, TlvField } from '../core';
import { byId } from './dom';
import { EXAMPLE_PIX_INPUT } from './examples';

const PALETTE_SIZE = 12;
const EXPLANATION_PROMPT = 'Toque em um trecho colorido do código para ver o que ele significa.';

interface SegmentDetails {
  readonly path: string;
  readonly value: string;
  readonly childIds: readonly string[];
  readonly colorClass: string;
}

/** Conecta a aba "Decodificar". */
export function initDecode(): void {
  const form = byId('decode-form', HTMLFormElement);
  const input = byId('decode-input', HTMLTextAreaElement);
  const exampleButton = byId('decode-example', HTMLButtonElement);
  const output = byId('decode-output', HTMLElement);
  const explanation = byId('decode-explanation', HTMLElement);
  const status = byId('decode-status', HTMLElement);

  const showExplanationPrompt = (message: string): void => {
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = message;
    explanation.replaceChildren(hint);
  };

  const analyze = (): void => {
    output.replaceChildren();
    const code = input.value.trim();
    const result = inspectBrCode(code);

    if (!result.ok) {
      showExplanationPrompt('Os campos aparecerão aqui quando o código puder ser lido.');
      output.append(renderReadError(result.error.message));
      status.textContent = `Não foi possível ler o código: ${result.error.message}`;
      return;
    }

    const { fields, crc, pix } = result.value;
    showExplanationPrompt(EXPLANATION_PROMPT);
    output.append(renderCrcCard(crc));

    if (pix.kind === 'dynamic') {
      output.append(renderDynamicCard(pix.url));
    } else if (pix.kind === 'none') {
      output.append(renderNoPixCard());
    }

    output.append(renderPayloadCard(fields, explanation));

    const crcSummary = crc.valid ? 'CRC confere.' : 'CRC não confere.';
    const pixSummary =
      pix.kind === 'dynamic'
        ? ' Pix dinâmico detectado.'
        : pix.kind === 'static'
          ? ' Pix estático.'
          : '';
    status.textContent = `Código analisado. ${crcSummary}${pixSummary}`;
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    analyze();
  });

  exampleButton.addEventListener('click', () => {
    const example = generateStaticPix(EXAMPLE_PIX_INPUT);
    if (!example.ok) {
      status.textContent = example.error.message;
      return;
    }
    input.value = example.value;
    analyze();
  });
}

function renderReadError(message: string): HTMLElement {
  const card = document.createElement('section');
  card.className = 'card status-card status-invalid';
  card.dataset.crcStatus = 'unreadable';

  const title = document.createElement('h2');
  title.className = 'status-title';
  title.textContent = 'Não foi possível ler o código';

  const detail = document.createElement('p');
  detail.className = 'status-detail';
  detail.textContent = message;

  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent =
    'Confira se o código foi colado por inteiro e sem quebras de linha no meio.';

  card.append(title, detail, hint);
  return card;
}

function renderCrcCard(crc: BrCodeCrcStatus): HTMLElement {
  const card = document.createElement('section');
  card.className = `card status-card ${crc.valid ? 'status-valid' : 'status-invalid'}`;
  card.dataset.crcStatus = crc.valid ? 'valid' : 'invalid';

  const title = document.createElement('h2');
  title.className = 'status-title';
  title.textContent = crc.valid ? 'CRC confere' : 'CRC não confere';

  const detail = document.createElement('p');
  detail.className = 'status-detail';

  const safety = document.createElement('p');
  safety.className = 'safety-note';

  if (crc.valid) {
    detail.append('O CRC16 informado (');
    const crcCode = document.createElement('code');
    crcCode.textContent = crc.informed;
    detail.append(crcCode, ') foi recalculado e confere com o conteúdo do código.');

    const strong = document.createElement('strong');
    strong.textContent = 'Isso não garante que o pagamento é seguro. ';
    safety.append(
      strong,
      'O CRC apenas indica que o código não sofreu erro de digitação ou alteração acidental. Confira sempre o recebedor, a chave e o valor no aplicativo do seu banco antes de pagar.',
    );
  } else {
    detail.textContent = crc.error.message;
    safety.textContent =
      'Não confie neste código enquanto o CRC não conferir: algum trecho pode ter sido alterado ou copiado errado.';
  }

  card.append(title, detail, safety);
  return card;
}

function renderDynamicCard(url: string): HTMLElement {
  const card = document.createElement('section');
  card.className = 'card dynamic-card';
  card.dataset.pixKind = 'dynamic';

  const title = document.createElement('h2');
  title.textContent = 'Pix dinâmico';

  const text = document.createElement('p');
  text.textContent =
    'Este código não traz uma chave Pix, e sim uma URL de payload. O Raio-X apenas exibe o endereço abaixo e não o acessa.';

  const urlElement = document.createElement('code');
  urlElement.className = 'dynamic-url';
  urlElement.setAttribute('aria-label', 'URL do payload do Pix dinâmico');
  urlElement.textContent = url;

  card.append(title, text, urlElement);
  return card;
}

function renderNoPixCard(): HTMLElement {
  const card = document.createElement('section');
  card.className = 'card info-card';

  const title = document.createElement('h2');
  title.textContent = 'Nenhum template Pix encontrado';

  const text = document.createElement('p');
  text.textContent =
    'Este BR Code não contém um campo de conta Pix (GUI br.gov.bcb.pix). Os campos coloridos abaixo ainda podem ser explorados, mas não há dados de Pix para interpretar.';

  card.append(title, text);
  return card;
}

function renderPayloadCard(fields: readonly TlvField[], explanation: HTMLElement): HTMLElement {
  const card = document.createElement('section');
  card.className = 'card payload-card';

  const heading = document.createElement('div');
  heading.className = 'section-heading';

  const title = document.createElement('h2');
  title.textContent = 'Código com campos coloridos';

  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent = 'Toque em qualquer trecho para ver o significado. Cada bloco colorido é um campo TLV.';

  heading.append(title, hint);

  const view = document.createElement('div');
  view.className = 'payload-view';
  view.setAttribute('role', 'group');
  view.setAttribute('aria-label', 'Campos do BR Code');

  renderFields(view, fields, explanation);

  card.append(heading, view);
  return card;
}

function renderFields(
  container: HTMLElement,
  fields: readonly TlvField[],
  explanation: HTMLElement,
): void {
  let colorCursor = 0;
  const segments: HTMLSpanElement[] = [];
  const details = new Map<string, SegmentDetails>();

  const select = (path: string): void => {
    for (const segment of segments) {
      const selected = segment.dataset.path === path;
      segment.classList.toggle('is-selected', selected);
      segment.setAttribute('aria-pressed', selected ? 'true' : 'false');
    }
    const info = details.get(path);
    if (info) {
      renderExplanation(explanation, info);
      scrollIntoViewIfNeeded(explanation);
    }
  };

  const createSegment = (text: string, path: string, colorClass: string): HTMLSpanElement => {
    const segment = document.createElement('span');
    const shortSegment = text.length <= 20 ? ' tlv-nowrap' : '';
    segment.className = `tlv-segment${shortSegment} ${colorClass}`;
    segment.dataset.path = path;
    segment.setAttribute('role', 'button');
    segment.tabIndex = 0;
    segment.setAttribute('aria-pressed', 'false');

    const explanationTitle = explainTlvField(path).title;
    segment.setAttribute('aria-label', `${explanationTitle} — campo ${path}`);
    segment.textContent = text;

    segment.addEventListener('click', () => select(path));
    segment.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        select(path);
      }
    });

    segments.push(segment);
    return segment;
  };

  const build = (field: TlvField, parentPath?: string): Node => {
    const path = parentPath === undefined ? field.id : `${parentPath}.${field.id}`;
    const colorClass = `tlv-color-${colorCursor % PALETTE_SIZE}`;
    colorCursor += 1;

    details.set(path, {
      path,
      value: field.value,
      childIds: field.children.map((child) => child.id),
      colorClass,
    });

    const header = `${field.id}${String(field.value.length).padStart(2, '0')}`;

    if (field.children.length === 0) {
      return createSegment(header + field.value, path, colorClass);
    }

    const group = document.createElement('span');
    group.className = 'tlv-field-group';
    group.append(createSegment(header, path, colorClass));
    for (const child of field.children) {
      group.append(build(child, path));
    }
    return group;
  };

  const fragment = document.createDocumentFragment();
  for (const field of fields) {
    fragment.append(build(field));
  }
  container.replaceChildren(fragment);
}

function renderExplanation(container: HTMLElement, info: SegmentDetails): void {
  const explanation = explainTlvField(info.path);

  const head = document.createElement('div');
  head.className = 'explain-head';

  const swatch = document.createElement('span');
  swatch.className = `explain-swatch ${info.colorClass}`;
  swatch.setAttribute('aria-hidden', 'true');

  const pathLabel = document.createElement('span');
  pathLabel.className = 'explain-path';
  pathLabel.textContent = `Campo ${info.path}`;

  head.append(swatch, pathLabel);

  const title = document.createElement('h3');
  title.textContent = explanation.title;

  const description = document.createElement('p');
  description.className = 'explain-description';
  description.textContent = explanation.description;

  container.replaceChildren(head, title, description);

  if (info.childIds.length === 0) {
    const valueBox = document.createElement('div');
    valueBox.className = 'explain-value';

    const label = document.createElement('span');
    label.className = 'explain-value-label';
    label.textContent = 'Valor no código';

    const value = document.createElement('code');
    value.textContent = info.value;

    valueBox.append(label, value);
    container.append(valueBox);
  } else {
    const note = document.createElement('p');
    note.className = 'explain-children';
    note.textContent = `Agrupa os subcampos ${info.childIds.join(', ')}. Toque em cada trecho colorido para entendê-los.`;
    container.append(note);
  }
}

function scrollIntoViewIfNeeded(element: HTMLElement): void {
  if (typeof element.scrollIntoView !== 'function') {
    return;
  }
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  element.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
}
