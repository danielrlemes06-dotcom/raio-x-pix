# src/core

Lógica pura do Raio-X do Pix: decodificação, explicação, validação e geração de BR Code (Pix Copia e Cola).

Regras:

- Sem DOM e sem APIs de navegador (`window`, `document`, `navigator`, `fetch`, etc.).
- Sem rede, sem armazenamento e sem efeitos colaterais.
- Funções determinísticas, com entradas e saídas tipadas.
- Pode ser importado por `src/ui` e pelos testes; nunca importa de `src/ui`.
