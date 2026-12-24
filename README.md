# Raio-X do Pix

Decodifique, entenda, valide e gere códigos Pix Copia e Cola (BR Code) diretamente no navegador, sem backend, sem cadastro e sem enviar nenhum dado para lugar nenhum. Licenciado sob [MIT](LICENSE).

## Demonstração

**Link da demo:** <https://danielrlemes06-dotcom.github.io/raio-x-pix/>

### Espaço para o GIF

![Demonstração do Raio-X do Pix](docs/demo.gif)

> **Espaço reservado para o GIF:** grave uma demonstração curta no celular (ou no desktop) mostrando a decodificação de um código, o toque em um campo colorido e a geração de um QR Code. Salve o arquivo como `docs/demo.gif` para que a imagem acima apareça nesta seção.

## Problema

O Pix Copia e Cola é uma sequência longa de letras e números que poucas pessoas conseguem interpretar. Quem recebe um código não sabe, só de olhar, qual é a chave do recebedor, o valor, a cidade, o identificador da transação ou se o código foi copiado por inteiro. Também é difícil perceber quando um caractere foi alterado ou quando o CRC não confere.

Além disso, testar geradores de BR Code costuma envolver colar dados pessoais em sites de terceiros. O Raio-X do Pix resolve isso de forma transparente:

- **Decodifica** o BR Code e mostra cada campo TLV com uma cor e uma explicação em português.
- **Confere o CRC16** e avisa quando o código pode estar corrompido.
- **Identifica Pix dinâmico** e exibe a URL do payload sem acessá-la.
- **Gera** Pix estático e desenha o QR Code localmente.
- **Não envia dados** para servidores: tudo roda no navegador, sem analytics, cookies de rastreamento ou requisições externas em tempo de execução.

> **Atenção:** o CRC conferir não garante que o pagamento é seguro. Ele apenas indica que o código não sofreu erro de digitação ou alteração acidental. Confira sempre o recebedor, a chave e o valor no aplicativo do seu banco antes de pagar.

## Como o BR Code funciona

O BR Code segue o padrão EMVCo QR Code Payment Specification (QRCPS MPM). O payload é uma sequência de campos no formato **TLV** (Tag, Length, Value):

- **Tag:** 2 dígitos que identificam o campo (ex.: `26`, `54`, `59`).
- **Length:** 2 dígitos decimais com o tamanho do valor, de `01` a `99`.
- **Value:** conteúdo do campo, com exatamente o tamanho informado.

Alguns campos são **templates**: o valor deles contém outros campos TLV. No Pix, o template `26` (Merchant Account Information) e o template `62` (Additional Data Field) carregam subcampos.

Os principais campos do Pix estático são:

| Campo | Significado | Exemplo |
| --- | --- | --- |
| `00` | Indicador do formato do payload | `01` |
| `01` | Forma de iniciação: `11` estático, `12` dinâmico | `11` |
| `26.00` | Identificador do arranjo (GUI) | `br.gov.bcb.pix` |
| `26.01` | Chave Pix do recebedor | `chave@exemplo.test` |
| `26.02` | Descrição opcional da cobrança | `Pagamento de teste` |
| `26.25` | URL do payload de um Pix dinâmico | `pix.exemplo.test/qr/1234` |
| `52` | Categoria do estabelecimento (MCC) | `0000` |
| `53` | Moeda (ISO 4217); `986` = Real | `986` |
| `54` | Valor da cobrança (ponto decimal) | `10.50` |
| `58` | País do recebedor (ISO 3166-1) | `BR` |
| `59` | Nome do recebedor (até 25 caracteres) | `Joao Exemplo` |
| `60` | Cidade do recebedor (até 15 caracteres) | `Cidade Teste` |
| `62.05` | Identificador da transação (txid) | `PEDIDO123` ou `***` |
| `63` | CRC16 do código, em 4 dígitos hexadecimais | `01FF` |

O **CRC16** usado no campo `63` é o CCITT-FALSE (polinômio `0x1021`, valor inicial `0xFFFF`, sem reflexão e sem XOR final), calculado em UTF-8 sobre todo o payload até o cabeçalho `6304` inclusive. Ele serve para detectar erros de digitação ou alterações acidentais, mas não é uma assinatura digital: qualquer pessoa pode recalcular o CRC depois de alterar o código.

No **Pix dinâmico**, o template `26` não traz uma chave no subcampo `01`, e sim uma URL de payload no subcampo `25`. O Raio-X do Pix apenas exibe essa URL como texto, sem acessá-la nem tentar resolver o pagamento.

## Como rodar

### Pré-requisitos

- [Node.js](https://nodejs.org/) 22 ou superior
- npm

### Instalação e desenvolvimento

```bash
npm install
npm run dev
```

O Vite está configurado com a base `/raio-x-pix/`. Em desenvolvimento, acesse:

<http://localhost:5173/raio-x-pix/>

### Scripts disponíveis

| Comando | Função |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento do Vite |
| `npm run build` | Executa o typecheck e gera o build estático em `dist/` |
| `npm run preview` | Serve o build localmente em `/raio-x-pix/` |
| `npm run typecheck` | Apenas verifica os tipos com `tsc --noEmit` |
| `npm test` | Executa os testes do núcleo e da interface com Vitest |
| `npm run test:watch` | Executa os testes em modo watch |

O build é totalmente estático e fica em `dist/`. Também é possível gerar o build e conferir localmente com:

```bash
npm run build
npm run preview
```

### Publicação no GitHub Pages

O workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) roda `npm test` e `npm run build` a cada push para `main` ou `master` (ou por execução manual) e publica o conteúdo de `dist/` no GitHub Pages.

Para habilitar no repositório:

1. Faça o push do projeto para o GitHub, no repositório `raio-x-pix`.
2. Em **Settings → Pages**, escolha **Source: GitHub Actions**.
3. Aguarde o workflow **Testes, build e GitHub Pages** concluir.
4. Acesse <https://danielrlemes06-dotcom.github.io/raio-x-pix/>.

O `base: '/raio-x-pix/'` em `vite.config.ts` precisa bater com o nome do repositório. Se o projeto for publicado em um domínio próprio ou em um site de usuário (`<usuario>.github.io`), ajuste a base e o link da demo.

## Estrutura do projeto

```text
src/
  core/   # Lógica pura: TLV, CRC16, parse, inspeção, explicação, geração e decodificação
  ui/     # Interface DOM, abas, campos coloridos, cópia, QR Code e estilos
tests/
  core/   # Testes unitários da lógica pura (ambiente Node)
  ui/     # Testes de interface com jsdom
index.html
```

Toda a lógica de `src/core` é determinística e não usa DOM, `window`, `document` ou I/O. A interface nunca insere dados do usuário com `innerHTML`.

## Limitações

- **Geração apenas de Pix estático.** O gerador cria BR Codes reutilizáveis (`01 = 11`), com chave Pix; não gera Pix dinâmico com URL.
- **Validação da chave é básica.** O gerador verifica tamanho e caracteres ASCII, mas não valida dígitos verificadores de CPF/CNPJ nem o formato específico de e-mail, telefone ou chave aleatória (EVP).
- **Decodificação estrutural, não homologação.** O parser valida a estrutura TLV e o CRC e explica os campos conhecidos, mas não substitui a validação semântica completa do Manual de Padrões para Iniciação do Pix do Banco Central.
- **CRC não é prova de segurança.** Um código pode ter CRC válido e ainda assim apontar para um recebedor malicioso ou ter sido adulterado com recálculo do CRC. Confirme sempre os dados no aplicativo do seu banco antes de pagar.
- **Pix dinâmico não é acessado.** A URL do payload é apenas exibida como texto; o Raio-X não faz requisições, não abre o endereço e não verifica o conteúdo do pagamento.
- **Sem leitura de QR Code por câmera ou imagem.** A aba Decodificar recebe o código Copia e Cola em texto; a aba Gerar desenha o QR Code, mas não há leitura de QR em imagem.
- **Sem histórico e sem persistência.** Nada é salvo em `localStorage`, banco de dados, URL ou logs. Recarregar a página limpa a tela.
- **Interface em pt-BR e foco no Pix brasileiro.** Outros arranjos que usem BR Code são exibidos, mas as explicações e a geração são voltadas ao Pix.

## Licença

Distribuído sob a licença [MIT](LICENSE).
