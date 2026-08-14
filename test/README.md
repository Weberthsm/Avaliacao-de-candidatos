# Testes — Software de Processo Avaliativo

Esta pasta é um **guarda-chuva**. Cada suíte abaixo é um projeto independente: instala, roda e
evolui sozinha. Não há workspaces nem pacote compartilhado — o `package.json` desta raiz só
contém atalhos de linha de comando, sem dependência alguma.

> **Regra de independência:** `api/` e `e2e/` não se conhecem. Nenhum arquivo de uma importa
> arquivo da outra. Cada uma funciona com a outra pasta ausente.

| Pasta | Suíte | Stack | Escopo | Situação |
|---|---|---|---|---|
| [`api/`](api/) | Testes de API | Mocha + Chai + Supertest + Mochawesome | 221 TCs de Camada `API` e `Ambas` | Fase 1 (US-01, US-02, US-03) |
| [`e2e/`](e2e/) | Testes de interface | Playwright | 133 TCs de Camada `Web` e `Ambas` | Planejada |
| [`perf/`](perf/) | Testes de performance | k6 | Endpoints críticos, NFR de 700 ms | Planejada |
| [`rastreabilidade/`](rastreabilidade/) | Ferramenta de auditoria | Node | Cruza a wiki com os testes existentes | Fase 1 |

## Como rodar

Na primeira vez, instale as dependências da suíte que vai usar:

```bash
cd api && npm ci
```

Depois, de dentro da suíte ou desta pasta — as duas formas funcionam:

```bash
cd api && npm test
```

```bash
npm test
```

Atalhos disponíveis nesta raiz:

| Comando | Delega para |
|---|---|
| `npm test` / `npm run test:api` | suíte de API |
| `npm run test:api:rapido` | API, sem os testes lentos |
| `npm run test:api:hml` | API contra homologação |
| `npm run test:api:report` | API com relatório HTML |
| `npm run diagnostico` | verificação isolada do ambiente |
| `npm run cobertura` | auditoria de cobertura |
| `npm run test:e2e` | suíte de interface (ainda não implementada) |

Os atalhos apenas repassam o comando para a pasta correspondente; a instalação e a execução
continuam sendo de cada suíte. Cada uma tem seu próprio `README.md` com as instruções completas.

## Origem dos casos de teste

Os casos de teste vivem na wiki do repositório, clonada à parte:

```
https://github.com/Weberthsm/Avaliacao-de-candidatos.wiki.git
```

Cada arquivo `USNN-*.md` traz a tabela `## Casos de Teste` com as colunas
`TC | Título | Tipo | Camada | CTs cobertas`. A coluna **Camada** define de quem é o caso:

- `API` → só a suíte `api/`
- `Web` → só a suíte `e2e/`
- `Ambas` → as duas, cada uma na sua camada

A wiki é **insumo de escrita**, não dependência de execução: nenhuma suíte precisa dela para
rodar. A ferramenta `rastreabilidade/` a consulta sob demanda para apontar casos ainda sem teste.

## Rastreabilidade

Cada teste carrega o identificador do caso no próprio nome:

```
[US-01/TC03] Acesso com senha incorreta | Negativo | CT03
```

Formato: `[US-NN/TCnn] <título da wiki> | <Tipo> | <CTs cobertas>`. Isso aparece no relatório e
é o que a ferramenta de auditoria lê.
