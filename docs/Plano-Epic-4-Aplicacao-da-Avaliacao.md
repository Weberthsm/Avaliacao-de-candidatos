# Plano e Estratégia de Testes — Épico 4: Aplicação da Avaliação

**User Stories:** US-13 (Visualizar avaliações disponíveis), US-14 (Iniciar avaliação), US-15 (Responder questões), US-16 (Salvamento automático), US-17 (Revisar respostas), US-18 (Acompanhar o tempo restante), US-19 (Finalizar e enviar), US-20 (Envio automático ao esgotar o tempo), US-21 (Acompanhar saídas de janela), US-22 (Impedir cópia de conteúdo), US-35 (Continuidade da sessão durante a avaliação)

---

## 1. Épico e Estimativa Geral de Esforço em Testes

### Descrição do Épico

O Épico 4 cobre a execução da prova pelo candidato: disponibilidade e início da avaliação, registro de respostas com salvamento automático, revisão antes do envio, contagem regressiva do tempo, envio manual e automático, registro de saídas de janela, restrição de cópia e continuidade da sessão durante a prova. É o épico de maior risco do sistema — falhas aqui causam perda de respostas do candidato, tempo contado incorretamente ou avaliação encerrada indevidamente, com impacto direto e irreversível sobre o avaliado.

### Estimativa de Esforço

| Épico | Esforço |
|---|---|
| Aplicação da Avaliação | Alto |

---

## 2. User Stories e Estimativa de Esforço em Testes

| Código | Descrição | Esforço |
|---|---|---|
| US-13 | Visualizar avaliações disponíveis | Baixo |
| US-14 | Iniciar avaliação | Médio |
| US-15 | Responder questões | Médio |
| US-16 | Salvamento automático das respostas | Alto |
| US-17 | Revisar respostas antes do envio | Baixo |
| US-18 | Acompanhar o tempo restante | Médio-Alto |
| US-19 | Finalizar e enviar avaliação | Médio |
| US-20 | Envio automático ao esgotar o tempo | Alto |
| US-21 | Acompanhar saídas de janela do candidato | Médio |
| US-22 | Impedir cópia de conteúdo na prova | Baixo |
| US-35 | Continuidade da sessão durante a avaliação | Alto |

---

## 3. Condições de Teste e Camadas

Este documento contém as Condições de Teste derivadas das User Stories do sistema.

**Definição** — Condição de teste: um aspecto testável de um componente ou sistema que se destina a ser testado.

### US-13 — Visualizar avaliações disponíveis

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Listar apenas os processos ativos aos quais o candidato está vinculado | Processos não vinculados ou inativos não são exibidos | API |
| 2 | Não apresentar como disponíveis as avaliações já enviadas | Avaliação enviada não é oferecida para nova resposta | API |
| 3 | Respeitar a janela de datas na disponibilização das avaliações | Processo fora do período não fica disponível para iniciar | API |
| 4 | Apresentar como retomável a avaliação iniciada e ainda não enviada | Candidato consegue voltar à avaliação em andamento | API |
| 5 | Restringir a listagem às avaliações do próprio candidato | Avaliações de outros candidatos não são exibidas | API |
| 6 | Apresentar a lista de avaliações com sua situação na interface | Situação de cada avaliação exibida de forma clara | Web |

### US-14 — Iniciar avaliação

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Registrar a data e o horário de início da avaliação | Início persistido no momento da ação | API |
| 2 | Iniciar a contagem regressiva com base no tempo limite do processo | Tempo restante calculado a partir do limite configurado | API |
| 3 | Permitir o início da avaliação uma única vez por candidato | Nova tentativa de início é impedida | API |
| 4 | Retomar a avaliação já iniciada sem reiniciar o tempo | Candidato retorna ao ponto em que parou | API |
| 5 | Impedir o início de avaliação indisponível ou de processo não vinculado | Ação impedida | API |
| 6 | Disponibilizar as perguntas do processo na ordem definida | Questões exibidas conforme a ordenação configurada | API |
| 7 | Apresentar a tela de prova com a contagem regressiva já em andamento | Tempo visível desde o início | Web |

### US-15 — Responder questões

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Registrar resposta em texto livre para as perguntas abertas | Resposta persistida na avaliação | API |
| 2 | Registrar a seleção de uma única alternativa para as perguntas fechadas | Escolha persistida na avaliação | API |
| 3 | Validar a resposta conforme o tipo da pergunta | Resposta incompatível com o tipo é rejeitada | API |
| 4 | Impedir o registro de respostas fora do período de avaliação em andamento | Ação impedida | API |
| 5 | Impedir o registro de resposta para pergunta que não pertence à avaliação | Ação impedida | API |
| 6 | Restringir o registro de respostas ao próprio candidato da avaliação | Ação impedida para os demais usuários | API |
| 7 | Apresentar o campo de resposta conforme o tipo de pergunta | Texto livre para abertas e seleção única para fechadas | Web |

### US-16 — Salvamento automático das respostas

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Salvar a resposta automaticamente assim que fornecida ou alterada | Resposta persistida sem ação manual de salvar | Web/API |
| 2 | Confirmar ao candidato que a resposta foi salva | Confirmação "Resposta salva" exibida | Web |
| 3 | Preservar as respostas ao retornar a uma avaliação interrompida | Respostas anteriores recuperadas dentro do tempo | API |
| 4 | Manter apenas a última versão da resposta em salvamentos sucessivos | Sem duplicidade de respostas para a mesma questão | API |
| 5 | Tratar a falha de comunicação durante o salvamento automático | Candidato é informado e a resposta não é perdida | Web |
| 6 | Preservar as respostas já salvas quando o salvamento seguinte falha | Respostas anteriores permanecem íntegras | API |

### US-17 — Revisar respostas antes do envio

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Permitir a alteração das respostas enquanto a avaliação não for enviada | Nova resposta registrada | API |
| 2 | Substituir a resposta anterior a cada alteração | Apenas a resposta mais recente é considerada | API |
| 3 | Impedir a alteração de respostas após o envio | Ação impedida com mensagem de avaliação finalizada | API |
| 4 | Apresentar as respostas já registradas para revisão | Candidato visualiza o que respondeu antes de enviar | Web |

### US-18 — Acompanhar o tempo restante

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Exibir o tempo restante de forma contínua durante toda a avaliação | Contagem regressiva sempre visível | Web |
| 2 | Refletir automaticamente o tempo extra concedido pelo avaliador | Tempo exibido aumenta sem recarregar a página | Web |
| 3 | Manter a contagem do tempo com o candidato fora da janela da avaliação | Tempo restante reflete o período decorrido no retorno | Web/API |
| 4 | Calcular o tempo restante com base no servidor, e não no relógio do cliente | Alterações no relógio local não afetam a contagem | API |
| 5 | Encerrar a exibição do tempo quando a avaliação é enviada ou o tempo se esgota | Contagem interrompida no encerramento | Web |

### US-19 — Finalizar e enviar avaliação

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Exigir a confirmação explícita do candidato para o envio | Envio ocorre apenas após a confirmação | Web |
| 2 | Manter a avaliação em andamento quando a finalização não é confirmada | Candidato continua respondendo normalmente | Web |
| 3 | Registrar a data e o horário de término no envio | Término persistido no momento do envio | API |
| 4 | Bloquear as respostas para alteração após o envio | Nenhuma resposta pode ser modificada | API |
| 5 | Impedir o envio de avaliação já enviada | Ação impedida | API |
| 6 | Disponibilizar a pontuação das perguntas fechadas imediatamente após o envio | Pontuação parcial consultável pelo candidato | API |
| 7 | Indicar as perguntas abertas como pendentes de correção no resultado | Situação de aguardando correção exibida | API |

### US-20 — Envio automático ao esgotar o tempo

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Enviar automaticamente as respostas fornecidas quando o tempo se esgota | Respostas registradas até o momento são enviadas | API |
| 2 | Registrar o horário de término como o momento do esgotamento do tempo | Término persistido com o horário correto | API |
| 3 | Bloquear as respostas para alteração após o envio automático | Ação impedida com mensagem de tempo encerrado | API |
| 4 | Considerar o tempo extra concedido no momento do esgotamento | Envio automático ocorre somente ao fim do tempo acrescido | API |
| 5 | Efetivar o envio automático mesmo sem sessão ativa do candidato | Avaliação enviada independentemente de o candidato estar conectado | API |
| 6 | Apresentar ao candidato a mensagem de encerramento por tempo | "O tempo da avaliação foi encerrado" exibida | Web |

### US-21 — Acompanhar saídas de janela do candidato

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Registrar cada saída da janela com data e horário | Saída persistida na avaliação do candidato | API |
| 2 | Registrar apenas as saídas ocorridas durante a avaliação em andamento | Saídas fora da prova não são contabilizadas | API |
| 3 | Manter a contagem de tempo durante a saída de janela | Tempo não é interrompido | API |
| 4 | Disponibilizar o total de saídas por candidato no acompanhamento de resultados | Quantidade de saídas visível ao avaliador | API |
| 5 | Detectar a saída da janela na interface da prova | Evento de saída capturado e enviado ao servidor | Web |

### US-22 — Impedir cópia de conteúdo na prova

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Indisponibilizar as ações de copiar, recortar e colar nas áreas de resposta | Ações não são realizadas | Web |
| 2 | Aplicar a restrição tanto aos campos de texto quanto à seleção de alternativas | Restrição válida em todos os tipos de questão | Web |
| 3 | Aplicar a restrição às diferentes formas de acionamento das ações | Atalhos de teclado e menu de contexto igualmente bloqueados | Web |
| 4 | Manter a restrição durante toda a avaliação em andamento | Comportamento consistente do início ao envio | Web |

### US-35 — Continuidade da sessão durante a avaliação

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Manter o candidato na avaliação em andamento mesmo sem interação | Candidato não é desconectado por inatividade | Web/API |
| 2 | Não tratar a leitura ou reflexão sem alteração de respostas como motivo de encerramento | Acesso preservado durante períodos longos sem ação | API |
| 3 | Retomar a avaliação no ponto de parada após interrupção externa | Candidato volta exatamente onde parou dentro do tempo | Web/API |
| 4 | Preservar as respostas já salvas na retomada | Respostas anteriores íntegras | API |
| 5 | Contar normalmente o tempo decorrido durante a interrupção | Tempo restante reflete o período de ausência | API |
| 6 | Aplicar o envio automático quando o tempo se esgota com a sessão interrompida | Avaliação enviada com as respostas salvas | API |
| 7 | Distinguir a continuidade na prova da expiração por inatividade fora da avaliação | Regra de expiração aplicada apenas fora da avaliação em andamento | API |

---

## 4. Missões de Teste Exploratório

**Explore** o ciclo completo da prova: iniciar → responder → interromper → retomar → enviar
**Com** quedas de conexão, fechamento da janela, troca de aba e retomadas em momentos diferentes do tempo
**Para** descobrir se alguma interrupção causa perda de respostas ou reinício indevido da avaliação

---

**Explore** o comportamento do tempo da avaliação
**Com** tempo extra concedido durante a prova, alteração do relógio do cliente, ausência prolongada e esgotamento com a sessão fechada
**Para** descobrir divergências entre o tempo exibido ao candidato e o tempo efetivamente aplicado pelo servidor

---

**Explore** o salvamento automático das respostas
**Com** digitação contínua, alterações rápidas na mesma questão, respostas longas e falhas intermitentes de rede
**Para** descobrir se há respostas duplicadas, sobrescritas em ordem errada ou confirmações de salvamento sem persistência

---

**Explore** a fronteira entre o envio manual e o envio automático
**Com** confirmação de envio nos segundos finais, concessão de tempo extra durante o envio e envio simultâneo em duas abas
**Para** descobrir se há condições de corrida no encerramento da avaliação

---

## 5. Testes Não Funcionais

| Tipo | Teste | Resultado Esperado |
|---|---|---|
| **Segurança** | O gabarito das questões fechadas não deve trafegar para o candidato durante a prova | Alternativa correta ausente nas respostas da API consumidas pela tela de prova |
| **Segurança** | O candidato deve responder e enviar apenas a sua própria avaliação | Requisições com identificador de avaliação de outro candidato são rejeitadas |
| **Segurança** | O tempo de prova deve ser controlado pelo servidor | Manipulações no cliente não estendem o tempo disponível |
| **Confiabilidade** | O salvamento automático deve tolerar instabilidade de rede | Nenhuma resposta confirmada como salva é perdida após reconexão |
| **Confiabilidade** | O envio automático deve ocorrer mesmo sem sessão ativa | Avaliação com tempo esgotado consta como enviada ao retornar |
| **Performance** | As requisições de resposta e salvamento devem ter resposta em até 700 ms | O tempo médio de resposta em condições normais de uso deve ser de até 700 ms |
| **Performance** | A prova deve suportar candidatos respondendo simultaneamente | Tempo de resposta mantido com o volume esperado de candidatos concorrentes |

---

## 6. Automação de Testes

| ID | Condição | Resultado Esperado | Camada |
|---|---|---|---|
| 1 | Executar testes automatizados de disponibilidade e início da avaliação | Todos os cenários devem passar com o status esperado | API |
| 2 | Executar testes automatizados de registro, alteração e salvamento de respostas | Retornar os códigos de status esperados conforme a regra | API |
| 3 | Executar testes automatizados de envio manual, envio automático e bloqueio pós-envio | Alterações após o encerramento devem ser rejeitadas | API |
| 4 | Executar testes automatizados de retomada da avaliação após interrupção | Respostas e tempo restante preservados | API |
| 5 | Executar testes end-to-end da prova, incluindo contagem regressiva e restrição de cópia | Comportamento da tela de prova conforme as regras | Web |

**Arquivos de teste — API (Mocha + Supertest):**
```
test/api/us13-avaliacoes-disponiveis/
test/api/us14-iniciar-avaliacao/
test/api/us15-responder-questoes/
test/api/us16-salvamento-automatico/
test/api/us17-revisar-respostas/
test/api/us19-finalizar-envio/
test/api/us20-envio-automatico/
test/api/us21-saidas-de-janela/
test/api/us35-continuidade-sessao/
```

**Arquivos de teste — E2E (Playwright + TypeScript):**
```
playwright/specs/us13-avaliacoes-disponiveis/
playwright/specs/us14-iniciar-avaliacao/
playwright/specs/us15-responder-questoes/
playwright/specs/us16-salvamento-automatico/
playwright/specs/us18-tempo-restante/
playwright/specs/us19-finalizar-envio/
playwright/specs/us22-impedir-copia/
playwright/specs/us35-continuidade-sessao/
```

---

## 7. Mapeamento dos Dados de Teste

| Dado | Tipo | Responsável | Status |
|---|---|---|---|
| Candidato vinculado a processo ativo | Massa de teste (seed) | QA | Criado |
| Candidato não vinculado (teste negativo) | Massa de teste (seed) | QA | Criado |
| Processo com tempo limite curto (teste de esgotamento) | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Processo com janela de datas encerrada | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Avaliação iniciada e não enviada | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Avaliação já enviada | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Respostas parciais salvas (teste de retomada) | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Concessão de tempo extra em avaliação em andamento | Massa de teste (gerado em teste) | QA | Criado sob demanda |

---

## 8. Defeitos Conhecidos

| ID | Defeito | Camada |
|---|---|---|
| — | Nenhum defeito registrado até o momento — preencher durante a execução dos testes | — |
