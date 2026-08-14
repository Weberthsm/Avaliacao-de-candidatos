# Plano e Estratégia de Testes — Épico 2: Banco de Perguntas

**User Stories:** US-04 (Cadastrar pergunta aberta), US-05 (Cadastrar pergunta fechada), US-06 (Localizar perguntas), US-07 (Editar e excluir pergunta)

---

## 1. Épico e Estimativa Geral de Esforço em Testes

### Descrição do Épico

O Épico 2 cobre a manutenção do banco de perguntas do avaliador: cadastro de perguntas abertas e fechadas com peso e gabarito, localização e consulta de perguntas já criadas, e a edição e exclusão condicionadas ao não vínculo com processos avaliativos. É o insumo de todo o processo avaliativo — a integridade de peso, alternativas e gabarito definida aqui determina diretamente a correção e a pontuação nos épicos seguintes.

### Estimativa de Esforço

| Épico | Esforço |
|---|---|
| Banco de Perguntas | Médio |

---

## 2. User Stories e Estimativa de Esforço em Testes

| Código | Descrição | Esforço |
|---|---|---|
| US-04 | Cadastrar pergunta aberta | Baixo |
| US-05 | Cadastrar pergunta fechada | Médio |
| US-06 | Localizar perguntas | Baixo |
| US-07 | Editar e excluir pergunta | Médio-Alto |

---

## 3. Condições de Teste e Camadas

Este documento contém as Condições de Teste derivadas das User Stories do sistema.

**Definição** — Condição de teste: um aspecto testável de um componente ou sistema que se destina a ser testado.

### US-04 — Cadastrar pergunta aberta

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Validar campos obrigatórios da pergunta aberta | Não realizar o cadastro | API |
| 2 | Validar que o peso informado é um valor positivo | Não realizar o cadastro com peso zero ou negativo | API |
| 3 | Permitir o cadastro sem as instruções de resposta | Pergunta cadastrada normalmente | API |
| 4 | Disponibilizar a pergunta cadastrada no banco do avaliador | Pergunta passa a constar na listagem | API |
| 5 | Garantir que a pergunta aberta não possua gabarito nem alternativas | Pergunta criada apenas com enunciado, peso e instruções | API |
| 6 | Vincular a pergunta ao avaliador que a criou | Pergunta associada apenas ao seu autor | API |
| 7 | Apresentar feedback visual para os erros de validação | Mensagem por campo no formulário | Web |

### US-05 — Cadastrar pergunta fechada

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Validar campos obrigatórios da pergunta fechada | Não realizar o cadastro | API |
| 2 | Validar a quantidade mínima de alternativas | Não realizar o cadastro com menos de duas alternativas | API |
| 3 | Exigir a indicação da alternativa correta | Não realizar o cadastro sem gabarito | API |
| 4 | Permitir apenas uma alternativa indicada como correta | Não realizar o cadastro com mais de uma correta | API |
| 5 | Validar que o peso informado é um valor positivo | Não realizar o cadastro com peso zero ou negativo | API |
| 6 | Persistir a pergunta com suas alternativas e o respectivo gabarito | Pergunta disponível no banco com o conjunto completo de alternativas | API |
| 7 | Vincular a pergunta ao avaliador que a criou | Pergunta associada apenas ao seu autor | API |
| 8 | Apresentar feedback visual na montagem das alternativas e do gabarito | Mensagem por campo no formulário | Web |

### US-06 — Localizar perguntas

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Restringir a listagem às perguntas criadas pelo próprio avaliador | Perguntas de outros avaliadores não são exibidas | API |
| 2 | Filtrar as perguntas com base nos filtros disponíveis | Apenas as perguntas correspondentes ao filtro são exibidas | API |
| 3 | Buscar perguntas por palavra contida no enunciado | Apenas as perguntas cujo enunciado contém o termo são exibidas | API |
| 4 | Combinar filtro e busca na mesma consulta | Resultado atende simultaneamente aos dois critérios | API |
| 5 | Tratar a consulta sem resultados correspondentes | Listagem vazia sem erro | API |
| 6 | Visualizar os detalhes da pergunta conforme o seu tipo | Instruções para abertas; alternativas com indicação da correta para fechadas | API |
| 7 | Apresentar a listagem e os detalhes da pergunta na interface | Dados exibidos de forma legível ao avaliador | Web |

### US-07 — Editar e excluir pergunta

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Permitir a edição de pergunta não vinculada a nenhuma avaliação | Alteração salva | API |
| 2 | Impedir a edição de pergunta vinculada a uma avaliação | Edição bloqueada com mensagem de impedimento | API |
| 3 | Permitir a exclusão de pergunta não vinculada a nenhuma avaliação | Pergunta removida do banco | API |
| 4 | Impedir a exclusão de pergunta vinculada a uma avaliação | Exclusão bloqueada com mensagem de impedimento | API |
| 5 | Substituir integralmente o conjunto de alternativas na edição | Alternativas anteriores deixam de existir | API |
| 6 | Aplicar as validações do tipo de pergunta na edição | Alterações inválidas são rejeitadas com a mesma regra do cadastro | API |
| 7 | Remover as alternativas junto com a pergunta excluída | Nenhuma alternativa órfã permanece no sistema | API |
| 8 | Restringir a edição e a exclusão ao avaliador dono da pergunta | Ação impedida para os demais usuários | API |
| 9 | Apresentar as mensagens de bloqueio de edição e exclusão | Motivo do impedimento exibido ao usuário | Web |

---

## 4. Missões de Teste Exploratório

**Explore** o cadastro de perguntas fechadas variando a composição das alternativas
**Com** quantidades limite, alternativas repetidas, textos longos e múltiplas marcações de gabarito
**Para** descobrir se alguma combinação atravessa as validações e gera pergunta inconsistente

---

**Explore** a trava de edição e exclusão por vínculo com processos
**Com** perguntas recém-vinculadas, processos em rascunho, processos publicados e vínculos removidos
**Para** descobrir se existe alguma janela em que a pergunta vinculada consegue ser alterada ou excluída

---

**Explore** a localização de perguntas no banco
**Com** filtros combinados, termos parciais, acentuação, variação de maiúsculas e volume alto de registros
**Para** descobrir se a busca retorna perguntas de outros avaliadores ou omite resultados esperados

---

## 5. Testes Não Funcionais

| Tipo | Teste | Resultado Esperado |
|---|---|---|
| **Segurança** | O banco de perguntas deve ser isolado por avaliador | Consultas e alterações com identificador de pergunta de outro avaliador são rejeitadas |
| **Segurança** | O gabarito das perguntas fechadas não deve ser exposto a usuários com papel de avaliado | Campo de alternativa correta ausente nas respostas destinadas ao candidato |
| **Performance** | A listagem de perguntas deve responder em até 700 ms com volume representativo | Tempo médio de resposta de até 700 ms com o banco de perguntas populado |
| **Usabilidade** | Os erros de validação devem indicar o campo de origem | Mensagem exibida junto ao campo correspondente |

---

## 6. Automação de Testes

| ID | Condição | Resultado Esperado | Camada |
|---|---|---|---|
| 1 | Executar testes automatizados de cadastro de perguntas abertas e fechadas | Todos os cenários devem passar com o status esperado | API |
| 2 | Executar testes automatizados de listagem, filtro e busca de perguntas | Retornar apenas as perguntas correspondentes ao avaliador e aos critérios | API |
| 3 | Executar testes automatizados da trava de edição e exclusão por vínculo | Retornar os códigos de status esperados conforme a regra | API |

**Arquivos de teste — API (Mocha + Supertest):**
```
test/api/us04-pergunta-aberta/
test/api/us05-pergunta-fechada/
test/api/us06-localizar-perguntas/
test/api/us07-editar-excluir-pergunta/
```

**Arquivos de teste — E2E (Playwright + TypeScript):**
```
playwright/specs/us04-pergunta-aberta/
playwright/specs/us05-pergunta-fechada/
playwright/specs/us06-localizar-perguntas/
playwright/specs/us07-editar-excluir-pergunta/
```

---

## 7. Mapeamento dos Dados de Teste

| Dado | Tipo | Responsável | Status |
|---|---|---|---|
| Avaliador com banco de perguntas populado | Massa de teste (seed) | QA | Criado |
| Segundo avaliador com perguntas próprias | Massa de teste (seed) | QA | Criado |
| Pergunta aberta não vinculada a processo | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Pergunta fechada não vinculada a processo | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Pergunta vinculada a processo publicado | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Pergunta com enunciado contendo termo de busca | Massa de teste (seed) | QA | Criado |
| Payloads inválidos de pergunta (teste negativo) | Dados estáticos | QA | Criado |

---

## 8. Defeitos Conhecidos

| ID | Defeito | Camada |
|---|---|---|
| — | Nenhum defeito registrado até o momento — preencher durante a execução dos testes | — |
