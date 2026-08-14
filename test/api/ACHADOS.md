# Achados da automação

Registro das divergências entre o que a especificação exige e o que a aplicação
faz. A suíte assere o requisito, então cada divergência aparece como um teste
vermelho até que alguém decida de que lado está o erro.

Situação em 14/08/2026 — **60 casos automatizados**:

| Fase | User Stories | Casos | Aprovados | Reprovados |
|---|---|---:|---:|---:|
| 1 | US-01, US-02, US-03 | 27 | 26 | 1 |
| 2 | US-04, US-05, US-06, US-07 | 33 | 31 | 2 |
| 3 | US-08, US-09, US-10, US-11 | 32 | 30 | 2 |
| 4 | US-13 a US-17, US-19, US-21 | 40 | 40 | 0 |
| 5 | US-23 a US-30 | 48 | 46 | 2 |
| | **Total** | **180** | **173** | **7** |

---

## Confirmado

### A-01 — Mensagem de campos obrigatórios no cadastro

| | |
|---|---|
| **Caso** | US-03/TC03 — Cadastro sem campo obrigatório |
| **Natureza** | Divergência entre especificação e implementação |
| **Situação** | Em aberto — precisa de decisão |

**O que a wiki exige** (`US03-Cadastro-de-Usuarios.md`, critérios de aceitação):

```gherkin
Cenário: Cadastro sem campo obrigatório
  Quando cadastro um usuário sem informar o e-mail
  Então o cadastro é rejeitado
  E vejo a mensagem "Informe todos os campos obrigatórios"
```

**O que a aplicação faz:** rejeita corretamente com 400, mas devolve uma lista
com uma mensagem por campo, e nunca a frase acima:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": ["Informe o nome", "Informe um e-mail válido"]
}
```

**Análise.** A rejeição funciona; o que diverge é o texto. E, neste caso, o
comportamento da aplicação parece melhor que o requisito: apontar o campo
específico é mais útil ao usuário do que uma frase genérica, e é o que a
interface precisa para destacar o campo com erro — inclusive é o que o TC11
(Camada Web, "Feedback de erro por campo no formulário") descreve. Os dois casos
da mesma User Story se contradizem.

**Encaminhamento sugerido:** corrigir a wiki, não a aplicação. O critério de
aceitação da US-03 deveria descrever a validação por campo, alinhando-se ao
TC11. Feita a correção, ajustar a asserção em
`specs/us03-cadastro-usuarios/cadastro.spec.js`.

**Enquanto não houver decisão**, o teste permanece vermelho — é o registro vivo
do problema.

---

### A-02 — Mensagem de peso obrigatório no cadastro de pergunta

| | |
|---|---|
| **Caso** | US-04/TC03 — Cadastro sem peso |
| **Natureza** | Divergência entre especificação e implementação |
| **Situação** | Em aberto — mesma classe de A-01 |

**O que a wiki exige:** `"Informe o peso da pergunta"` quando o campo é omitido.

**O que a aplicação faz:** rejeita com 400, mas emite os textos padrão do
validador:

```json
["O peso deve ser maior que zero", "peso must be an integer number"]
```

Note que a mensagem é enganosa: o peso não foi informado, e a resposta diz que
ele "deve ser maior que zero". Um usuário que leia isso procura um campo que não
preencheu.

**Encaminhamento sugerido:** aqui, ao contrário de A-01, o ajuste cabe à
**aplicação**. Basta uma mensagem no decorator do DTO distinguindo campo ausente
de valor inválido. O texto `"O peso deve ser maior que zero"` já existe e está
correto para o TC04 — falta o de ausência.

O mesmo vale para `US-08/TC02` (`"Informe a nota mínima de aprovação"`), que
entra na Fase 3.

---

### A-03 — A busca por enunciado não ignora acentuação

| | |
|---|---|
| **Caso** | US-06/TC04 — Buscar com termo em caixa e acentuação diferentes |
| **Natureza** | Defeito da aplicação |
| **Situação** | Em aberto |

**O que a wiki exige** (CT03, e o título do caso é explícito): a busca deve
encontrar a pergunta independentemente de caixa **e de acentuação**.

**O que a aplicação faz:** encontra ignorando a caixa, mas não a acentuação.
Procurar por `avaliacao` não retorna a pergunta cujo enunciado contém
`avaliação`.

**Causa.** `questions.service.ts` usa:

```ts
{ enunciado: { contains: busca, mode: 'insensitive' } }
```

O `mode: 'insensitive'` do Prisma resolve apenas diferença de caixa — ele vira
`ILIKE` no PostgreSQL. Acentuação exige normalização, tipicamente a extensão
`unaccent`:

```sql
CREATE EXTENSION IF NOT EXISTS unaccent;
-- e a consulta passa a comparar unaccent(enunciado) com unaccent($1)
```

**Por que importa.** Em português, digitar sem acento é o comportamento mais
comum em campo de busca. O usuário que procura `avaliacao` conclui que a
pergunta não existe e a cadastra de novo — exatamente o oposto do que a US-06
quer ("encontre rapidamente as perguntas que desejo reutilizar").

**Encaminhamento sugerido:** corrigir a aplicação. Como `unaccent` exige uma
extensão do PostgreSQL, a alteração inclui uma migration.

---

### A-04 — Republicar um processo já ativo é permitido

| | |
|---|---|
| **Caso** | US-11/TC07 — Publicar processo que já está ativo |
| **Natureza** | Defeito da aplicação |
| **Situação** | Em aberto |

**O que a wiki exige** (CT05): *"Impedir a publicação de processo que já está
ativo — Ação impedida"*. O caso é classificado como **Negativo**.

**O que a aplicação faz:** `publish` verifica apenas se há ao menos uma pergunta
e um candidato (`processes.service.ts`). Não há checagem do status atual, então
publicar um processo `ATIVO` responde **200** e regrava `ATIVO`.

**Por que importa.** Hoje o efeito é inofensivo, mas a mesma ausência de guarda
permite publicar um processo **`ENCERRADO`**, reabrindo uma avaliação já
finalizada — com candidatos que já enviaram respostas. O TC07 não chega a
exercitar esse caminho, e vale um caso adicional para ele.

**Encaminhamento sugerido:** corrigir a aplicação. `publish` deveria aceitar
apenas processos em `RASCUNHO`, como `update` já faz:

```ts
if (processo.status !== StatusProcesso.RASCUNHO) {
  throw new BadRequestException('Apenas processos em rascunho podem ser publicados');
}
```

---

### A-05 — A wiki documenta nomes de campo que a API rejeita

| | |
|---|---|
| **Casos** | US-08 e US-10 (corpo das requisições) |
| **Natureza** | Documentação divergente |
| **Situação** | Em aberto — não quebra teste, quebra quem integra |

Dois corpos documentados na wiki não são aceitos pela aplicação:

| Onde | A wiki documenta | O DTO espera |
|---|---|---|
| `POST /processes` | `tempoLimiteMinutos` | `tempoMinutos` |
| `POST /processes/:id/candidates` | `candidatos` | `candidatoIds` |
| `PUT /answers/:id/grade` | `pontuacao` | `pontos` |
| `PATCH /attempts/:id/approve` | `justificativa` | *(campo inexistente)* |

Não é apenas um detalhe de nome. Como o `ValidationPipe` roda com
`forbidNonWhitelisted: true`, o campo documentado é **rejeitado** com 400
(`property tempoLimiteMinutos should not exist`) — e, junto, o campo real vem
faltando. Quem escrever um cliente a partir da wiki recebe erro de validação sem
entender o motivo.

O caso de `justificativa` é diferente dos demais: não é só o nome que diverge —
**o campo não existe no modelo**. A wiki promete registrar a justificativa da
decisão manual, e não há onde guardá-la. Ou o exemplo sai da documentação, ou o
campo precisa ser criado (`Tentativa.justificativaAprovacao`), o que também
atenderia melhor o CT03 da US-27 ("origem e conteúdo da decisão consultáveis").

Os testes usam os nomes reais e passam. O registro fica para quem for corrigir a
documentação.

---

### A-06 — Colunas de data sem fuso, preenchidas em UTC

| | |
|---|---|
| **Onde** | Todas as colunas de data do schema |
| **Natureza** | Risco de dados — não quebra a API, quebra quem consulta o banco |
| **Situação** | Em aberto |
| **Descoberto em** | US-21/TC01, ao verificar o horário de uma saída de janela |

**O que acontece.** As colunas de data são `TIMESTAMP(3)` — sem fuso horário — e
o Prisma grava nelas o instante em **UTC**. O servidor PostgreSQL desta máquina
está configurado em `America/Sao_Paulo`.

O resultado é que o valor armazenado não corresponde ao fuso da sessão do banco.
Uma consulta SQL comum erra por três horas:

```sql
-- Parece correto, e está errado: o dado está em UTC, now() está em BRT
SELECT * FROM log_aba_saidas WHERE ocorrido_em > now() - interval '1 hour';
```

**Por que a API não é afetada.** O Prisma lê e escreve pelo mesmo caminho, e
serializa em ISO com `Z`. O ciclo fecha coerente, então nenhum endpoint devolve
horário errado — e nenhum teste de API percebeu isso nas três fases anteriores.

**Quem é afetado.** Qualquer consumidor que não passe pelo Prisma:

- relatórios e painéis de BI ligados direto no banco;
- scripts de manutenção (o repositório já tem `scripts/reparar-respostas.ts`);
- consultas manuais de apoio ou de investigação de incidente;
- uma futura migração de dados.

Todos leriam horários três horas deslocados, e o erro é do tipo que passa
despercebido — os valores parecem plausíveis.

**Encaminhamento sugerido:** migrar as colunas de data para `TIMESTAMPTZ`. O
PostgreSQL passa a guardar o instante absoluto e converte para o fuso de quem
consulta, tornando a leitura correta por qualquer caminho. É uma migration com
impacto em todas as tabelas e merece ser avaliada com calma — mas quanto mais
dados acumularem, mais cara fica.

**Como a suíte lida com isso.** As verificações de horário no banco comparam
contra `now() AT TIME ZONE 'UTC'`, colocando os dois lados no mesmo referencial
(`support/banco.js`). Assim os testes independem do fuso de quem os executa — o
que também importa para o CI, que roda em UTC.

---

### A-07 — Correção aceita em avaliação ainda não enviada

| | |
|---|---|
| **Caso** | US-24/TC07 — Corrigir avaliação que ainda não foi enviada |
| **Natureza** | Defeito da aplicação |
| **Situação** | Em aberto |

**O que a wiki exige** (CT05): *"Impedir a correção de avaliação que ainda não foi
enviada — Ação impedida"*.

**O que a aplicação faz:** `AnswersService.grade` verifica a posse da resposta e
o tipo da questão, mas **não** o status da tentativa. Corrigir uma prova ainda
`EM_ANDAMENTO` responde 200 e grava a pontuação.

**Por que importa.** É o defeito mais consequente encontrado até aqui, porque os
dois lados continuam operando sobre a mesma prova:

1. o avaliador pontua uma resposta que o candidato ainda pode reescrever — a
   nota passa a valer para um texto que deixou de existir;
2. pior, corrigir a última questão aberta pendente dispara
   `recalcularAposCorrecao`, que marca a tentativa como **`CORRIGIDA`** e pode
   definir a aprovação. Uma prova em andamento é encerrada por fora, sem envio
   do candidato — que perde o acesso para continuar respondendo.

O caminho é alcançável pela interface: `GET /attempts/:id/correction` já devolve
`respostaId` para provas em andamento, então o avaliador que abrir a correção
cedo demais consegue pontuar.

**Encaminhamento sugerido:** corrigir a aplicação, alinhando `grade` ao que
`save` já faz:

```ts
if (tentativa.status === StatusTentativa.EM_ANDAMENTO) {
  throw new BadRequestException('A avaliação ainda não foi enviada');
}
```

---

### A-08 — Decisão manual aceita em processo do modo automático

| | |
|---|---|
| **Caso** | US-27/TC05 — Decisão manual em processo configurado como automático |
| **Natureza** | Contradição entre documentos — precisa de decisão |
| **Situação** | Em aberto |

Dois documentos do próprio projeto dizem coisas diferentes:

| Fonte | O que diz |
|---|---|
| Wiki, US-27 CT04 | *"Aplicar a decisão manual conforme o modo de aprovação configurado — Ação permitida apenas nos modos que a preveem"* |
| ADR-010 | *"a decisão manual sempre prevalece e não é sobrescrita por correção automática posterior"* |

Pela wiki, `PATCH /attempts/:id/approve` deveria ser recusado quando o processo
está em modo `AUTOMATICO`. Pela ADR, o avaliador tem a palavra final em qualquer
configuração. A aplicação segue a ADR e aceita em todos os modos.

**Não é um defeito de implementação** — é uma especificação em conflito consigo
mesma. O teste segue o critério de aceitação (a decisão vigente registrada na
wiki) e por isso falha, deixando a contradição visível em vez de escondida.

**Encaminhamento sugerido:** decidir qual documento vale e alinhar o outro.
A leitura da ADR parece mais defensável — se o avaliador é responsável pelo
processo, restringir sua decisão pelo modo de cálculo automático adiciona pouco
e atrapalha em casos legítimos de exceção. Se essa for a escolha, o CT04
precisa ser reescrito.

---

## Comportamentos verificados que merecem registro

Não são defeitos; são pontos em que uma leitura apressada da especificação
levaria a um teste errado. Ficam documentados para as próximas fases.

### O bloqueio de acesso responde 401 na quinta falha, não 403

`registrarFalha` grava `bloqueadoAte` **antes** de a exceção ser lançada
(`auth.service.ts`). Então a quinta tentativa incorreta já deixa a conta
bloqueada, mas ainda responde `401 Credenciais inválidas`. O primeiro
`403 Acesso bloqueado temporariamente` aparece na sexta requisição.

Um teste que espere 403 na quinta falha reprova sem que haja defeito. É por isso
que US-01/TC05 confirma o bloqueio consultando o banco, e US-01/TC06 verifica o
403 na requisição seguinte.

### O token renovado pode ser idêntico ao original

O middleware reemite o token a cada requisição autenticada (ADR-017). Com o
mesmo payload e dentro do mesmo segundo, o campo `iat` é igual e o JWT resultante
é idêntico byte a byte.

Asserir `renovado !== original` produziria falhas intermitentes. US-01/TC12
verifica o que de fato importa: que o token devolvido autentica.

### O status 403 tem quatro significados distintos

Perfil sem permissão, recurso de outro usuário, conta bloqueada e recurso em
estado incompatível — todos respondem 403, com mensagens diferentes. Asserir
apenas o código deixaria passar um teste que recebeu o 403 errado, por um motivo
que não é o testado.

O helper `expect403(resposta, categoria)` obriga a declarar qual das quatro é
esperada.

### O Swagger de `PATCH /questions/:id` contradiz o código

O controller anota `@ApiResponse({ status: 403, description: 'Pergunta em
processo ativo não pode ser editada' })`, mas o serviço lança
`BadRequestException` — **400**. A wiki está certa: o exemplo de resposta em
`US07-Editar-Excluir-Pergunta.md` mostra `statusCode: 400`.

Não é defeito de comportamento, e por isso US-07/TC02 e TC04 passam. Mas quem
escrever um cliente a partir do Swagger vai tratar o status errado. Vale corrigir
a anotação.

Há ainda um detalhe de texto no mesmo ponto: a descrição fala em "processo
ativo", enquanto a trava vale para vínculo com **qualquer** processo, incluindo
rascunho (ADR-024).

### Negar acesso a pergunta alheia responde 400, não 403

Ao tentar vincular a um processo uma pergunta de outro avaliador (US-09/TC02), a
resposta é `400 Uma ou mais perguntas não foram encontradas`, e não um 403.

Não é defeito: a consulta em `addQuestions` já filtra por dono, então a pergunta
de fato "não é encontrada" naquele escopo. E a mensagem tem uma virtude — não
revela que a pergunta existe e pertence a outra pessoa. Um 403 seria mais
preciso semanticamente, mas vazaria essa informação.

A wiki classifica o caso como "Permissão" e o CT diz apenas "Ação impedida", sem
fixar o código. O teste verifica que a ação é impedida e que nada foi vinculado.

### Iniciar uma avaliação já iniciada devolve 201, não erro

US-14/TC04 é classificado como **Negativo** e o critério de aceitação diz "a ação
é impedida **E** retorno ao ponto em que parei sem reiniciar o tempo" — duas
frases que puxam para lados diferentes.

A aplicação segue a segunda: `POST /attempts` para um par candidato/processo que
já tem tentativa responde **201 com a tentativa existente** (RN-14.4, ADR-012).
Não há erro.

O teste verifica a garantia que a regra realmente protege: a segunda chamada
devolve a **mesma** tentativa, não reescreve `iniciadoEm`, não devolve o
cronômetro cheio e não cria um segundo registro. Escrever este caso esperando
4xx seria seguir a letra e perder a intenção.

### `scoreParcial` conta apenas as questões fechadas

Durante a correção das abertas, `scoreParcial` **não se move** — ele soma só o
que veio da correção automática. O que muda a cada correção é `abertasPendentes`,
e `scoreTotal` aparece somente quando a última aberta é pontuada.

Um teste de "resultado atualizado a cada correção" (US-25/TC05) que observasse
`scoreParcial` concluiria, erradamente, que nada acontece. O caso acompanha
`abertasPendentes` e a virada do `scoreTotal`.

### O peso é inteiro — pesos fracionados são impossíveis

US-25/TC07 pede "percentual com pesos fracionados", mas `Pergunta.peso` é `Int`
no modelo **e** `@IsInt()` no DTO. Não há como cadastrar peso decimal.

O caso foi automatizado no que ele de fato protege: pesos heterogêneos (3, 7 e 5)
que produzem um percentual não redondo, onde erro de arredondamento apareceria.
Se a intenção original era outra, o TC precisa ser reescrito.

### Questões em branco são materializadas no envio

`finalizar` cria uma linha de resposta para toda pergunta do processo que o
candidato não tocou. Sem isso a questão sumiria do resultado e da correção — e
não haveria `respostaId` para o avaliador pontuar, tornando a prova impossível de
concluir.

É o que faz US-23/TC03 (fechada não respondida vale zero) funcionar sem erro de
processamento.

### O gabarito não vaza durante a prova

`GET /attempts/:id` devolve as alternativas das questões fechadas **sem** o campo
`correta` — enquanto o mesmo dado, consultado pelo avaliador em
`GET /questions/:id`, traz a indicação. A separação está correta e é verificada
em US-14/TC08.

### O guard de perfil decide antes da validação do corpo

A ordem do pipeline do NestJS é middleware, guard, pipe. Um usuário sem
permissão recebe 403 mesmo enviando corpo vazio ou identificador inexistente —
e é o comportamento correto: a negativa não deve revelar se o recurso existe.

Isso barateia os casos de permissão, que não precisam de massa montada.

---

## Divergências previstas para as próximas fases

Levantadas na análise do código, ainda **não confirmadas por teste**. Registradas
para triagem antecipada — quando a fase correspondente for automatizada, estes
são os pontos onde o vermelho é esperado.

Nenhuma pendência prevista para as fases restantes além das já registradas
acima. As Fases 6 e 7 reaproveitam cenários já cobertos; a Fase 7 concentra os
casos dependentes de relógio real.

Além disso, não há tratamento de erros do Prisma (`P2002`, `P2025`) em lugar
nenhum: qualquer violação de constraint que escape das pré-checagens vira 500.
O caminho mais provável é a criação concorrente de dois usuários com o mesmo
e-mail, já que a verificação de duplicidade em `users.service.ts` não é
transacional. Vale um caso de teste dedicado.
