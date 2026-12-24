import indexHtml from '../../index.html?raw';

/** Carrega o HTML real da aplicação no document do jsdom, sem executar scripts. */
export function loadIndexHtml(): void {
  const parsed = new DOMParser().parseFromString(indexHtml, 'text/html');
  const bodyNodes = Array.from(parsed.body.childNodes, (node) => document.importNode(node, true));
  document.body.replaceChildren(...bodyNodes);
}

/** Busca um elemento por ID garantindo o tipo esperado nos testes. */
export function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new Error(`Elemento #${id} não encontrado ou com tipo inesperado.`);
  }
  return element;
}

export function dispatchSubmit(form: HTMLFormElement): void {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}
