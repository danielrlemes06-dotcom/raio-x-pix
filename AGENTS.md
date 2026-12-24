# AGENTS.md — Raio-X do Pix

Site estático que decodifica, explica, valida e gera códigos Pix Copia e Cola (BR Code).
Interface em português do Brasil.

## Regras invioláveis

- **Tudo no navegador.** Sem backend. Nenhum dado do usuário (códigos Pix, chaves, valores, dados de cobrança) pode sair do navegador.
- **Sem analytics e sem rastreamento.** Nada de telemetria, cookies de rastreamento, pixels, gravação de sessão ou scripts de terceiros.
- **Sem requisições externas em runtime.** Fontes, CDNs, imagens e scripts devem ser servidos junto com o site, a partir de `public/` ou do bundle.
- **Sem persistência silenciosa.** Não gravar dados do usuário em `localStorage`, URL ou logs. Se no futuro houver histórico, deve ser local, explícito e opcional.
- **Interface em pt-BR.** Textos, mensagens de erro, rótulos e estados vazios em português do Brasil.
- **Build estático.** `npm run build` gera arquivos estáticos em `dist/`, publicáveis em qualquer hospedagem estática.

## Stack

- TypeScript em modo `strict`, Vite sem framework de UI e Vitest.
- Sem React, Vue, Svelte ou similares; sem bibliotecas de UI.
- npm como gerenciador de pacotes (`package-lock.json` versionado).
- Dependências mínimas: justifique qualquer nova dependência e prefira código próprio em `src/core`.

## Comandos

| Comando             | Função                                       |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Servidor de desenvolvimento do Vite          |
| `npm run build`     | Typecheck + build estático em `dist/`        |
| `npm run preview`   | Serve o build localmente                     |
| `npm run typecheck` | Apenas `tsc --noEmit`                        |
| `npm test`          | Testes (Vitest, execução única)              |
| `npm run test:watch`| Testes em modo watch                         |

## Estrutura

- `src/core/` — lógica pura: decodificação, explicação, validação e geração de BR Code.
  - Proibido usar DOM, `window`, `document`, APIs de navegador ou I/O.
  - Funções determinísticas, testáveis em ambiente Node.
  - Não pode importar de `src/ui`.
- `src/ui/` — apresentação: DOM, eventos, estados da tela e estilos. Pode importar de `src/core`.
- `tests/` — testes Vitest espelhando `src/`. Lógica de core em `tests/core/` (ambiente `node`); UI em `tests/ui/` (ambiente DOM, configurado quando necessário).
- `index.html` — shell da aplicação, com `<html lang="pt-BR">`.

## Código

- Respeitar as opções strict do `tsconfig.json` (inclui `noUncheckedIndexedAccess` e `exactOptionalPropertyTypes`).
- Evitar `any`, `as` desnecessário e `@ts-ignore`; se inevitável, justificar em comentário.
- Tipar explicitamente as fronteiras de `src/core` (entrada, saída e erros).
- Nunca inserir dados vindos do usuário via `innerHTML`; usar `textContent`, `createElement` ou equivalente.
- Acessibilidade: HTML semântico, rótulos em inputs, foco visível, contraste adequado e navegação por teclado.

## Testes

- Toda regra de `src/core` deve ter testes em `tests/core/`, cobrindo casos válidos, inválidos e limites.
- Testes não fazem rede e não dependem de estado global.
- Antes de concluir uma alteração, `npm test`, `npm run typecheck` e `npm run build` devem passar.
- Remover `--passWithNoTests` do script `test` quando os primeiros testes forem adicionados.
