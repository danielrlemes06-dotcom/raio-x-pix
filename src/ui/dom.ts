/** Busca um elemento por ID e garante o tipo de elemento esperado. */
export function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new Error(`Elemento #${id} não encontrado ou com tipo inesperado.`);
  }
  return element;
}
