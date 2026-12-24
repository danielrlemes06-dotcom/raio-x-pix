import { byId } from './dom';

interface TabEntry {
  readonly tab: HTMLButtonElement;
  readonly panel: HTMLElement;
}

/** Conecta as abas "Decodificar" e "Gerar", incluindo navegação por teclado. */
export function initTabs(): void {
  const entries: readonly TabEntry[] = [
    { tab: byId('tab-decode', HTMLButtonElement), panel: byId('panel-decode', HTMLElement) },
    { tab: byId('tab-generate', HTMLButtonElement), panel: byId('panel-generate', HTMLElement) },
  ];

  const activate = (selectedIndex: number, moveFocus: boolean): void => {
    entries.forEach((entry, index) => {
      const selected = index === selectedIndex;
      entry.tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      entry.tab.tabIndex = selected ? 0 : -1;
      entry.panel.hidden = !selected;
    });
    if (moveFocus) {
      entries[selectedIndex]?.tab.focus();
    }
  };

  entries.forEach((entry, index) => {
    entry.tab.addEventListener('click', () => activate(index, false));
    entry.tab.addEventListener('keydown', (event) => {
      const lastIndex = entries.length - 1;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        activate(index === lastIndex ? 0 : index + 1, true);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        activate(index === 0 ? lastIndex : index - 1, true);
      } else if (event.key === 'Home') {
        event.preventDefault();
        activate(0, true);
      } else if (event.key === 'End') {
        event.preventDefault();
        activate(lastIndex, true);
      }
    });
  });

  activate(0, false);
}
