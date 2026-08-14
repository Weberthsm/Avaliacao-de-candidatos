# Plano e Estratégia de Testes — Épico 3: Processo Avaliativo

**User Stories:** US-08 (Criar processo avaliativo), US-09 (Selecionar perguntas para o processo), US-10 (Adicionar candidatos ao processo), US-11 (Publicar processo), US-12 (Conceder tempo extra durante a avaliação)

---

## 1. Épico e Estimativa Geral de Esforço em Testes

### Descrição do Épico

O Épico 3 cobre a montagem e a liberação da avaliação: criação do processo com suas configurações (tempo limite, nota mínima, modo de aprovação, exibição de gabarito e janela de datas), seleção e ordenação das perguntas, vínculo dos candidatos, publicação com pré-requisitos e concessão de tempo extra durante a prova. É o épico que define as regras sob as quais a avaliação será aplicada e corrigida — configurações erradas aqui se propagam para todos os épicos seguintes.

### Estimativa de Esforço

| Épico | Esforço |
|---|---|
| Processo Avaliativo | Alto |

---

## 2. User Stories e Estimativa de Esforço em Testes

| Código | Descrição | Esforço |
|---|---|---|
| US-08 | Criar processo avaliativo | Médio |
| US-09 | Selecionar perguntas para o processo | Médio |
| US-10 | Adicionar candidatos ao processo | Médio |
| US-11 | Publicar processo | Médio |
| US-12 | Conceder tempo extra durante a avaliação | Médio-Alto |

---

## 3. Condições de Teste e Camadas

Este documento contém as Condições de Teste derivadas das User Stories do sistema.

**Definição** — Condição de teste: um aspecto testável de um componente ou sistema que se destina a ser testado.

### US-08 — Criar processo avaliativo

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Validar campos obrigatórios do processo | Não realizar a criação | API |
| 2 | Validar os valores aceitos para o modo de aprovação | Não aceitar modo diferente de automático, manual ou ambos | API |
| 3 | Validar a faixa e o formato do tempo limite e da nota mínima | Não realizar a criação com valores inválidos | API |
| 4 | Permitir a criação sem as datas de início e fim | Processo criado e mantido aberto até o encerramento manual | API |
| 5 | Validar a coerência entre as datas de início e fim quando informadas | Não aceitar período inconsistente | API |
| 6 | Criar o processo no estado de rascunho | Processo não disponível aos candidatos até a publicação | API |
| 7 | Registrar a opção de exibição do gabarito ao candidato | Configuração persistida e aplicada na divulgação do resultado | API |
| 8 | Vincular o processo ao avaliador que o criou | Processo acessível apenas ao seu responsável | API |
| 9 | Apresentar feedback visual para os erros de validação | Mensagem por campo no formulário | Web |

### US-09 — Selecionar perguntas para o processo

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Vincular ao processo perguntas do banco do próprio avaliador | Perguntas passam a compor o processo | API |
| 2 | Impedir o vínculo de perguntas pertencentes a outro avaliador | Ação impedida | API |
| 3 | Definir e alterar a ordem de exibição das perguntas | Perguntas exibidas na ordem escolhida | API |
| 4 | Preservar o peso de cada pergunta dentro do processo | Peso da pergunta mantido para a pontuação | API |
| 5 | Não oferecer novamente para seleção as perguntas já vinculadas | Lista de seleção apresenta apenas perguntas ainda não adicionadas | API |
| 6 | Visualizar as perguntas já vinculadas ao processo na ordem definida | Lista de perguntas do processo exibida corretamente | API |
| 7 | Exigir ao menos uma pergunta para a publicação do processo | Publicação bloqueada sem perguntas | API |
| 8 | Apresentar a montagem e a ordenação das perguntas na interface | Ordem definida refletida na tela do processo | Web |

### US-10 — Adicionar candidatos ao processo

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Restringir a adição de candidatos a usuários com papel de avaliado | Ação impedida para usuários de outro papel | API |
| 2 | Impedir a adição do mesmo candidato mais de uma vez no processo | Ação impedida com mensagem de duplicidade | API |
| 3 | Não oferecer novamente para seleção os candidatos já vinculados | Lista de seleção apresenta apenas candidatos ainda não adicionados | API |
| 4 | Visualizar os candidatos já vinculados ao processo | Lista de candidatos do processo exibida corretamente | API |
| 5 | Restringir a visualização e a resposta do processo aos candidatos vinculados | Processo não aparece para avaliados não vinculados | API |
| 6 | Restringir a gestão de candidatos ao avaliador responsável pelo processo | Ação impedida para os demais avaliadores | API |
| 7 | Apresentar a lista de vinculados e as mensagens de impedimento na interface | Feedback claro ao avaliador | Web |

### US-11 — Publicar processo

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Impedir a publicação de processo sem perguntas | Publicação bloqueada com mensagem de impedimento | API |
| 2 | Impedir a publicação de processo sem candidatos | Publicação bloqueada com mensagem de impedimento | API |
| 3 | Publicar o processo que atende aos pré-requisitos | Processo passa a ficar ativo | API |
| 4 | Respeitar a data de início na disponibilização ao candidato | Processo indisponível para iniciar antes da data prevista | API |
| 5 | Impedir a publicação de processo que já está ativo | Ação impedida | API |
| 6 | Restringir a publicação ao avaliador responsável pelo processo | Ação impedida para os demais avaliadores | API |
| 7 | Apresentar as mensagens de bloqueio de publicação | Motivo do impedimento exibido ao usuário | Web |

### US-12 — Conceder tempo extra durante a avaliação

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Conceder tempo extra apenas com a avaliação do candidato em andamento | Tempo extra aplicado ao candidato | API |
| 2 | Impedir a concessão de tempo extra após o envio ou encerramento da avaliação | Ação impedida com mensagem de avaliação finalizada | API |
| 3 | Validar o valor de tempo extra informado | Não aceitar valores inválidos | API |
| 4 | Somar o tempo extra ao tempo original da avaliação | Tempo restante do candidato aumenta no valor concedido | API |
| 5 | Registrar as concessões de tempo extra realizadas | Concessão fica registrada e rastreável | API |
| 6 | Refletir o novo tempo restante ao candidato sem recarregar a página | Contagem regressiva atualizada imediatamente | Web |
| 7 | Restringir a concessão ao avaliador responsável pelo processo | Ação impedida para os demais avaliadores | API |

---

## 4. Missões de Teste Exploratório

**Explore** o ciclo de montagem do processo: criação → perguntas → candidatos → publicação
**Com** a heurística de "caminho feliz" seguida de tentativas de publicar em cada estágio incompleto
**Para** descobrir se os pré-requisitos de publicação são realmente aplicados em todas as ordens de montagem

---

**Explore** a janela de datas do processo
**Com** datas de início futura, término já passado, ausência de datas e alterações após a publicação
**Para** descobrir se a disponibilidade ao candidato acompanha corretamente as datas configuradas

---

**Explore** a concessão de tempo extra durante uma avaliação em andamento
**Com** concessões sucessivas, concessão instantes antes do esgotamento e concessão simultânea ao envio do candidato
**Para** descobrir se há condições de corrida entre o tempo extra e o encerramento da avaliação

---

## 5. Testes Não Funcionais

| Tipo | Teste | Resultado Esperado |
|---|---|---|
| **Segurança** | O processo deve ser acessível apenas ao avaliador responsável e aos candidatos vinculados | Requisições de outros usuários são rejeitadas por falta de permissão |
| **Segurança** | As configurações do processo devem ser validadas no servidor | Alterações enviadas diretamente à API com valores inválidos são rejeitadas |
| **Performance** | A atualização do tempo restante após concessão de tempo extra deve chegar ao candidato em poucos segundos | Contagem do candidato reflete o acréscimo sem recarregar a página |
| **Performance** | As requisições devem ter resposta em até 700 ms | O tempo médio de resposta em condições normais de uso deve ser de até 700 ms |

---

## 6. Automação de Testes

| ID | Condição | Resultado Esperado | Camada |
|---|---|---|---|
| 1 | Executar testes automatizados de criação e configuração do processo | Todos os cenários devem passar com o status esperado | API |
| 2 | Executar testes automatizados de vínculo de perguntas e candidatos | Retornar os códigos de status esperados conforme a regra | API |
| 3 | Executar testes automatizados dos pré-requisitos de publicação e da concessão de tempo extra | Publicações e concessões indevidas devem ser rejeitadas | API |

**Arquivos de teste — API (Mocha + Supertest):**
```
test/api/us08-criar-processo/
test/api/us09-selecionar-perguntas/
test/api/us10-adicionar-candidatos/
test/api/us11-publicar-processo/
test/api/us12-tempo-extra/
```

**Arquivos de teste — E2E (Playwright + TypeScript):**
```
playwright/specs/us08-criar-processo/
playwright/specs/us09-selecionar-perguntas/
playwright/specs/us10-adicionar-candidatos/
playwright/specs/us11-publicar-processo/
playwright/specs/us12-tempo-extra/
```

---

## 7. Mapeamento dos Dados de Teste

| Dado | Tipo | Responsável | Status |
|---|---|---|---|
| Avaliador responsável com banco de perguntas | Massa de teste (seed) | QA | Criado |
| Segundo avaliador (teste de isolamento) | Massa de teste (seed) | QA | Criado |
| Avaliados disponíveis para vínculo | Massa de teste (seed) | QA | Criado |
| Processo em rascunho sem perguntas | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Processo em rascunho sem candidatos | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Processo publicado e ativo | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Processo com data de início futura | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Avaliação em andamento (para tempo extra) | Massa de teste (gerado em teste) | QA | Criado sob demanda |

---

## 8. Defeitos Conhecidos

| ID | Defeito | Camada |
|---|---|---|
| — | Nenhum defeito registrado até o momento — preencher durante a execução dos testes | — |
