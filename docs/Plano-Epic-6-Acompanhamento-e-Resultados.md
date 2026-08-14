# Plano e Estratégia de Testes — Épico 6: Acompanhamento e Resultados

**User Stories:** US-29 (Acompanhar minhas avaliações), US-30 (Visualizar detalhes da avaliação corrigida), US-31 (Acompanhar candidatos do processo), US-32 (Conhecer o tempo de resposta e a média do processo), US-33 (Ser avisado sobre novos envios), US-34 (Ser avisado sobre o resultado disponível)

---

## 1. Épico e Estimativa Geral de Esforço em Testes

### Descrição do Épico

O Épico 6 cobre a divulgação e o acompanhamento dos resultados: consulta do candidato às suas avaliações e aos detalhes da correção, acompanhamento do avaliador sobre os candidatos do processo, apuração do tempo de resposta e da média, e os avisos de novo envio e de resultado disponível. É o épico de saída do sistema — concentra o risco de exposição indevida de dados entre candidatos e de divulgação de resultado antes da conclusão da correção.

### Estimativa de Esforço

| Épico | Esforço |
|---|---|
| Acompanhamento e Resultados | Médio-Alto |

---

## 2. User Stories e Estimativa de Esforço em Testes

| Código | Descrição | Esforço |
|---|---|---|
| US-29 | Acompanhar minhas avaliações | Médio |
| US-30 | Visualizar detalhes da avaliação corrigida | Médio-Alto |
| US-31 | Acompanhar candidatos do processo | Médio |
| US-32 | Conhecer o tempo de resposta e a média do processo | Médio |
| US-33 | Ser avisado sobre novos envios | Baixo |
| US-34 | Ser avisado sobre o resultado disponível | Baixo |

---

## 3. Condições de Teste e Camadas

Este documento contém as Condições de Teste derivadas das User Stories do sistema.

**Definição** — Condição de teste: um aspecto testável de um componente ou sistema que se destina a ser testado.

### US-29 — Acompanhar minhas avaliações

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Listar as avaliações enviadas pelo candidato com o seu andamento | Cada avaliação exibida com a situação correspondente | API |
| 2 | Restringir a listagem às avaliações do próprio candidato | Avaliações de outros candidatos não são exibidas | API |
| 3 | Apresentar o resultado apenas após a correção completa | Avaliação com pendências consta como aguardando correção | API |
| 4 | Refletir a mudança de andamento após a conclusão da correção | Situação atualizada sem intervenção do candidato | API |
| 5 | Tratar a consulta de candidato sem avaliações enviadas | Listagem vazia sem erro | API |
| 6 | Apresentar a lista com os estados de andamento na interface | Situações exibidas de forma clara ao candidato | Web |

### US-30 — Visualizar detalhes da avaliação corrigida

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Exibir, por questão, a resposta dada, os pontos obtidos e a observação do avaliador | Detalhamento completo por questão | API |
| 2 | Tratar as questões sem observação registrada | Detalhes exibidos sem erro, apenas sem a observação | API |
| 3 | Exibir o gabarito das questões fechadas quando o processo permite | Alternativa correta apresentada ao candidato | API |
| 4 | Ocultar o gabarito quando o processo não permite a exibição | Alternativa correta ausente na resposta e na tela | API |
| 5 | Exibir o feedback geral após a correção completa | Feedback do avaliador visível nos detalhes | API |
| 6 | Impedir o acesso aos detalhes antes da correção completa | Consulta bloqueada ou restrita ao resultado parcial | API |
| 7 | Restringir o acesso aos detalhes ao próprio candidato | Consulta de terceiros é impedida | API |
| 8 | Apresentar os detalhes por questão na interface | Resposta, pontuação, observação e gabarito exibidos conforme a regra | Web |

### US-31 — Acompanhar candidatos do processo

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Listar todos os candidatos vinculados ao processo, inclusive os que não iniciaram | Nenhum candidato vinculado fica fora do acompanhamento | API |
| 2 | Exibir o candidato que ainda não iniciou com a situação "Não iniciou" | Sem pontuação e sem ações de correção disponíveis | API |
| 3 | Exibir o andamento do envio, a pontuação e a situação de aprovação dos candidatos que iniciaram | Dados coerentes com o estado de cada avaliação | API |
| 4 | Informar quantas questões abertas ainda faltam corrigir por candidato | Quantidade de pendências exibida por candidato | API |
| 5 | Restringir o acompanhamento ao avaliador responsável pelo processo | Consulta de outros avaliadores é impedida | API |
| 6 | Apresentar o acompanhamento com acesso à correção de cada candidato | Navegação do acompanhamento para a correção | Web |

### US-32 — Conhecer o tempo de resposta e a média do processo

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Apurar o tempo do candidato como o intervalo entre o início e o término da avaliação | Tempo coerente com os horários registrados | API |
| 2 | Considerar apenas os candidatos que finalizaram no cálculo da média do processo | Candidatos em andamento e não iniciados não influenciam a média | API |
| 3 | Tratar o processo sem candidatos finalizados no cálculo da média | Média não apresentada ou apresentada como indisponível, sem erro | API |
| 4 | Apurar o tempo também nas avaliações encerradas por envio automático | Tempo considera o momento do esgotamento do tempo | API |
| 5 | Exibir o total de saídas de janela junto ao tempo de cada candidato | Quantidade de saídas apresentada com o tempo | API |
| 6 | Apresentar os tempos individuais e a média na interface de acompanhamento | Dados exibidos de forma legível ao avaliador | Web |

### US-33 — Ser avisado sobre novos envios

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Gerar o aviso quando o candidato finaliza a avaliação, de forma manual ou automática | Aviso criado nos dois tipos de finalização | API |
| 2 | Identificar o candidato e o processo correspondente no aviso | Aviso permite reconhecer a origem do envio | API |
| 3 | Direcionar o aviso apenas ao avaliador responsável pelo processo | Outros avaliadores não recebem o aviso | API |
| 4 | Manter o aviso disponível até ser marcado como lido | Aviso permanece na lista de pendentes | API |
| 5 | Marcar o aviso como lido e retirá-lo das pendências | Aviso deixa de constar como pendente | API |
| 6 | Apresentar os avisos pendentes na interface do avaliador | Avisos visíveis e acionáveis | Web |

### US-34 — Ser avisado sobre o resultado disponível

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Gerar o aviso quando o avaliador conclui a correção completa da avaliação | Aviso criado apenas na conclusão da correção | API |
| 2 | Não gerar aviso enquanto houver questões pendentes de correção | Nenhum aviso emitido em correção parcial | API |
| 3 | Direcionar o aviso apenas ao candidato da avaliação corrigida | Outros candidatos não recebem o aviso | API |
| 4 | Manter o aviso disponível até ser marcado como lido | Aviso permanece na lista de pendentes | API |
| 5 | Marcar o aviso como lido e retirá-lo das pendências | Aviso deixa de constar como pendente | API |
| 6 | Conduzir o candidato à área de resultados a partir do aviso | Acionamento do aviso leva ao resultado da avaliação | Web |

---

## 4. Missões de Teste Exploratório

**Explore** o isolamento de dados entre candidatos e entre avaliadores
**Com** consultas diretas à API usando identificadores de avaliações e processos de terceiros
**Para** descobrir se algum acompanhamento, detalhe de correção ou aviso é acessível a quem não é o dono

---

**Explore** a divulgação progressiva do resultado ao candidato
**Com** avaliações recém-enviadas, correção parcial das abertas, correção concluída e alterações posteriores de pontuação
**Para** descobrir se pontuação, gabarito ou feedback aparecem antes do momento previsto

---

**Explore** o ciclo de vida dos avisos de envio e de resultado
**Com** envios manuais e automáticos, correções concluídas em sequência, marcações de leitura repetidas e vários candidatos no mesmo processo
**Para** descobrir avisos duplicados, ausentes ou entregues ao destinatário errado

---

## 5. Testes Não Funcionais

| Tipo | Teste | Resultado Esperado |
|---|---|---|
| **Segurança** | O candidato deve acessar apenas as suas próprias avaliações e resultados | Requisições com identificador de outro candidato são rejeitadas |
| **Segurança** | O acompanhamento do processo deve ser restrito ao avaliador responsável | Requisições de outros avaliadores são rejeitadas |
| **Segurança** | O gabarito só deve ser exposto quando o processo permite | Alternativa correta ausente na resposta da API quando a exibição está desativada |
| **Performance** | O acompanhamento de candidatos deve responder em até 700 ms com volume representativo | Tempo médio de resposta de até 700 ms com o processo populado de candidatos |
| **Usabilidade** | As situações de andamento devem ser distinguíveis na listagem | Estados apresentados com rótulos claros e consistentes |

---

## 6. Automação de Testes

| ID | Condição | Resultado Esperado | Camada |
|---|---|---|---|
| 1 | Executar testes automatizados de consulta às avaliações e aos resultados do candidato | Retornar apenas os dados do próprio candidato, conforme a regra de visibilidade | API |
| 2 | Executar testes automatizados do acompanhamento de candidatos do processo | Todos os candidatos vinculados retornados com a situação correta | API |
| 3 | Executar testes automatizados de apuração de tempo e média do processo | Valores calculados conforme a regra em todos os cenários | API |
| 4 | Executar testes automatizados de geração e leitura dos avisos | Retornar os códigos de status esperados conforme a regra | API |

**Arquivos de teste — API (Mocha + Supertest):**
```
test/api/us29-minhas-avaliacoes/
test/api/us30-detalhes-avaliacao/
test/api/us31-acompanhar-candidatos/
test/api/us32-tempo-e-media/
test/api/us33-aviso-novo-envio/
test/api/us34-aviso-resultado/
```

**Arquivos de teste — E2E (Playwright + TypeScript):**
```
playwright/specs/us29-minhas-avaliacoes/
playwright/specs/us30-detalhes-avaliacao/
playwright/specs/us31-acompanhar-candidatos/
playwright/specs/us33-aviso-novo-envio/
playwright/specs/us34-aviso-resultado/
```

---

## 7. Mapeamento dos Dados de Teste

| Dado | Tipo | Responsável | Status |
|---|---|---|---|
| Candidato com avaliações em diferentes andamentos | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Candidato sem avaliações enviadas | Massa de teste (seed) | QA | Criado |
| Processo com candidato que não iniciou a avaliação | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Processo com candidatos finalizados (cálculo de média) | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Processo com exibição de gabarito habilitada | Massa de teste (seed) | QA | Criado |
| Processo com exibição de gabarito desabilitada | Massa de teste (seed) | QA | Criado |
| Avaliação com saídas de janela registradas | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Segundo avaliador e segundo candidato (teste de isolamento) | Massa de teste (seed) | QA | Criado |

---

## 8. Defeitos Conhecidos

| ID | Defeito | Camada |
|---|---|---|
| — | Nenhum defeito registrado até o momento — preencher durante a execução dos testes | — |
