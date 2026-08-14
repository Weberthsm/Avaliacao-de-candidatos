# Suíte de Testes de API

Testes de caixa-preta sobre a API do Software de Processo Avaliativo. Todas as
requisições saem por HTTP a partir de uma URL configurável, então a mesma suíte
roda contra o ambiente local, homologação ou produção sem alteração de código.

Projeto independente: não importa nada de `../e2e`, `../perf` nem do código da
aplicação em `../../api`.

## Como rodar

```bash
npm ci
npm test
```

Não é preciso subir nada antes. A suíte cria um banco descartável, aplica as
migrations, executa o seed, sobe a API numa porta livre, roda os testes e
desmonta tudo.

Pré-requisitos:

- Node.js 20+
- PostgreSQL acessível (o do `api/docker-compose.yml` ou uma instalação local),
  com um usuário que possa criar databases
- A aplicação compilada: `cd ../../api && npm run build`

Se algo falhar no arranque, verifique o ambiente isoladamente:

```bash
npm run diagnostico
```

## Scripts

| Comando | O que faz |
|---|---|
| `npm test` | Suíte completa no ambiente local |
| `npm run test:rapido` | Exclui os testes marcados `@lento` |
| `npm run test:hml` | Homologação, sem os testes que exigem banco ou controle de tempo |
| `npm run test:prod` | Produção, apenas os testes marcados `@smoke` |
| `npm run test:us -- "US-01"` | Filtra por texto do título |
| `npm run test:report` | Gera relatório HTML em `reports/` |
| `npm run diagnostico` | Provisiona o ambiente, mostra o que montou e desmonta |

## Ambientes

`TEST_ENV` seleciona o arquivo de configuração (`dev` é o padrão):

```
env/.env.dev    ambiente local — a suíte provisiona tudo
env/.env.hml    homologação — API já no ar
env/.env.prod   produção — somente leitura
```

Precedência, do menor para o maior: `env/.env.<ambiente>` →
`env/.env.<ambiente>.local` → variáveis já definidas no processo. Os arquivos
`.local` são ignorados pelo git e é onde ficam as credenciais reais.

### Como o banco é provisionado

`MODO` define de onde vem o banco:

| Modo | Comportamento |
|---|---|
| `auto` | Usa container se houver Docker; senão, o PostgreSQL local |
| `database` | `CREATE DATABASE` no PostgreSQL local, `DROP DATABASE` ao final |
| `container` | PostgreSQL em container (exige Docker e `@testcontainers/postgresql`) |
| `remote` | Nenhum provisionamento; usa `BASE_URL` |

Em qualquer modo gerenciado o banco é descartável e exclusivo da execução. O
banco de desenvolvimento nunca é tocado.

Para habilitar o modo container:

```bash
npm install --save-optional @testcontainers/postgresql
```

## Nomes dos testes

```
[US-01/TC03] Acesso com senha incorreta | Negativo | CT03
 └── caso     └── título da wiki          └── tipo   └── condições cobertas
```

O identificador entre colchetes liga o teste ao caso de teste da wiki e é o que
a ferramenta `../rastreabilidade` lê para apontar lacunas de cobertura.

## Tags

Um teste declara no título o que exige do ambiente. Quando a capacidade não
existe, ele é **pulado** e aparece como pendente no relatório — nunca como
aprovado.

| Tag | Exige | Ausente em |
|---|---|---|
| `@escrita` | criar dados | produção |
| `@db` | acesso direto ao banco | homologação e produção |
| `@tempo` | controle sobre a configuração da aplicação | homologação e produção |
| `@destrutivo` | alterar dados alheios ao teste | homologação e produção |
| `@lento` | mais de 10s de execução | — (filtro de conveniência) |
| `@smoke` | nada; seguro em qualquer ambiente | — |

O `--grep` dos scripts é otimização. A garantia real é a guarda em
`setup/root-hooks.js`, que roda antes de cada teste: um `npm test` apontado para
produção por engano pula os destrutivos em vez de executá-los.

## Decisões que costumam gerar dúvida

**Por que não há limpeza entre os testes.** O banco é descartado ao final da
execução; dentro dela, o isolamento vem de dados únicos. Cada usuário, processo
e título carrega o identificador da execução. É a única estratégia que funciona
igual em homologação, onde apagar dados não é opção — e evita manter duas
versões dos mesmos testes.

**Por que `sinon` não é usado.** Fake timers substituem o relógio do processo que
os chama, que aqui é o do Mocha. O relógio que decide o resultado é o da
aplicação, em outro processo. Para os casos que dependem de tempo, o estado
temporal gravado no banco é recuado por SQL (`support/relogio.js`); o resto é
verificado por diferença entre duas leituras.

**Por que a massa é criada por HTTP e não por SQL.** Inserir direto no banco
contorna as regras de negócio e produz estados que a aplicação nunca produziria.
Além disso, o setup por HTTP funciona igual nos três ambientes.

**Por que a asserção de erro não usa o campo `error`.** Ele carrega a reason
phrase padrão do NestJS — `"Bad Request"`, `"Forbidden"` —, não uma categoria de
negócio. O que distingue um erro de validação de um erro de regra é o tipo de
`message`: array no primeiro caso, string no segundo. Ver `support/asserts.js`.

## Estrutura

```
ambiente/    provisionamento: providers de banco, processo da API, prontidão
setup/       configuração, contexto da execução, hooks globais
support/     cliente HTTP, asserções, factories de massa, manipulação de tempo
fixtures/    dados de entrada das validações
specs/       os testes, uma pasta por User Story
```

## Testes que falham de propósito

A suíte assere o que a especificação exige, não o que a aplicação faz hoje.
Quando os dois divergem, o teste fica vermelho e o vermelho é o registro do
problema — cabe decidir se a correção é na aplicação ou na especificação.

As divergências conhecidas estão no relatório da fase. Nenhum teste vermelho
deve ser ignorado sem classificação.
