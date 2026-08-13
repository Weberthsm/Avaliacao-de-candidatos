# Plano e Estratégia de Testes — Épico 5: Correção e Pontuação

**User Stories:** US-23 (Correção automática das questões fechadas), US-24 (Corrigir questões abertas), US-25 (Conhecer o resultado total do candidato), US-26 (Definição automática de aprovação), US-27 (Definição manual de aprovação), US-28 (Registrar feedback geral)

---

## 1. Épico e Estimativa Geral de Esforço em Testes

### Descrição do Épico

O Épico 5 cobre a apuração do desempenho do candidato: correção automática das questões fechadas pelo gabarito, correção manual das questões abertas com pontuação e observações, consolidação do resultado total e do percentual de desempenho, definição de aprovação automática ou manual e registro do feedback geral. É o épico que produz o resultado oficial da avaliação — erros de cálculo ou de visibilidade aqui alteram diretamente a aprovação do candidato.

### Estimativa de Esforço

| Épico | Esforço |
|---|---|
| Correção e Pontuação | Alto |

---

## 2. User Stories e Estimativa de Esforço em Testes

| Código | Descrição | Esforço |
|---|---|---|
| US-23 | Correção automática das questões fechadas | Médio |
| US-24 | Corrigir questões abertas | Médio |
| US-25 | Conhecer o resultado total do candidato | Alto |
| US-26 | Definição automática de aprovação | Médio-Alto |
| US-27 | Definição manual de aprovação | Médio |
| US-28 | Registrar feedback geral | Baixo |

---

## 3. Condições de Teste e Camadas

Este documento contém as Condições de Teste derivadas das User Stories do sistema.

**Definição** — Condição de teste: um aspecto testável de um componente ou sistema que se destina a ser testado.

### US-23 — Correção automática das questões fechadas

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Comparar a resposta do candidato com a alternativa correta cadastrada | Correção coerente com o gabarito da questão | API |
| 2 | Atribuir o peso total da questão em caso de acerto | Candidato recebe a pontuação integral da questão | API |
| 3 | Atribuir zero em caso de erro, sem pontuação parcial | Candidato não recebe pontos na questão | API |
| 4 | Tratar a questão fechada não respondida | Questão pontuada com zero, sem erro de processamento | API |
| 5 | Disponibilizar a pontuação das questões fechadas imediatamente após o envio | Pontuação consultável assim que a avaliação é enviada | API |
| 6 | Executar a correção automática uma única vez por avaliação enviada | Pontuação não é duplicada em reprocessamentos | API |

### US-24 — Corrigir questões abertas

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Validar a faixa permitida para a pontuação atribuída | Não aceitar pontuação negativa ou acima do peso da questão | API |
| 2 | Registrar a pontuação atribuída a cada questão aberta | Pontuação persistida na avaliação do candidato | API |
| 3 | Registrar a observação do avaliador junto à questão corrigida | Observação persistida e vinculada à questão | API |
| 4 | Permitir a alteração de uma pontuação já atribuída | Nova pontuação substitui a anterior | API |
| 5 | Impedir a correção de avaliação que ainda não foi enviada | Ação impedida | API |
| 6 | Restringir a correção ao avaliador responsável pelo processo | Ação impedida para os demais avaliadores | API |
| 7 | Apresentar a resposta do candidato junto aos campos de pontuação e observação | Tela de correção com os dados necessários à avaliação da resposta | Web |

### US-25 — Conhecer o resultado total do candidato

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Consolidar o resultado total somando os pontos das questões fechadas e abertas | Pontuação total coerente com as questões corrigidas | API |
| 2 | Calcular o percentual de desempenho sobre a soma dos pesos de todas as questões | Percentual coerente com a pontuação obtida | API |
| 3 | Exibir apenas o resultado parcial enquanto houver questões abertas pendentes | Resultado total não é apresentado antes da correção completa | API |
| 4 | Informar quantas questões abertas ainda faltam corrigir | Quantidade de pendências exibida no resultado | API |
| 5 | Atualizar o resultado a cada correção registrada | Valores refletem imediatamente a última correção | API |
| 6 | Consolidar o resultado de avaliação sem questões abertas | Resultado total disponível logo após o envio | API |
| 7 | Apresentar o resultado parcial e o consolidado na interface | Distinção clara entre parcial e final | Web |

### US-26 — Definição automática de aprovação

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Aplicar a definição automática somente quando o processo está configurado nesse modo | Processos em outros modos não têm definição automática | API |
| 2 | Realizar a definição automática somente após a correção de todas as questões abertas | Situação permanece indefinida enquanto houver pendências | API |
| 3 | Aprovar o candidato com desempenho igual ou superior à nota mínima | Candidato consta como aprovado | API |
| 4 | Reprovar o candidato com desempenho inferior à nota mínima | Candidato consta como reprovado | API |
| 5 | Tratar o desempenho exatamente igual à nota mínima | Candidato aprovado, conforme a regra de igual ou superior | API |
| 6 | Apresentar a situação de aprovação definida automaticamente | Situação visível no acompanhamento e no resultado | Web |

### US-27 — Definição manual de aprovação

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Registrar a aprovação ou a reprovação manual do candidato | Situação do candidato atualizada conforme a decisão | API |
| 2 | Fazer a decisão manual prevalecer sobre a definição automática | Resultado final reflete a decisão do avaliador | API |
| 3 | Manter a decisão manual registrada e visível no resultado do candidato | Origem e conteúdo da decisão consultáveis | API |
| 4 | Aplicar a decisão manual conforme o modo de aprovação configurado no processo | Ação permitida apenas nos modos que a preveem | API |
| 5 | Restringir a decisão manual ao avaliador responsável pelo processo | Ação impedida para os demais avaliadores | API |
| 6 | Apresentar a situação e a origem da decisão na interface | Distinção entre decisão manual e automática | Web |

### US-28 — Registrar feedback geral

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Registrar o feedback geral em texto livre vinculado à avaliação do candidato | Feedback persistido na avaliação correta | API |
| 2 | Permitir a alteração do feedback já registrado | Novo texto substitui o anterior | API |
| 3 | Ocultar o feedback do candidato enquanto a correção não estiver completa | Feedback não é exibido antes da conclusão da correção | API |
| 4 | Exibir o feedback ao candidato após a correção completa | Feedback disponível no resultado | API |
| 5 | Restringir o registro do feedback ao avaliador responsável pelo processo | Ação impedida para os demais avaliadores | API |
| 6 | Apresentar as áreas de escrita e de leitura do feedback | Feedback legível para o candidato e editável para o avaliador | Web |

---

## 4. Missões de Teste Exploratório

**Explore** a consolidação do resultado ao longo da correção
**Com** avaliações mistas (abertas e fechadas), correções parciais, alterações de pontuação já registrada e pesos variados
**Para** descobrir divergências entre a pontuação total, o percentual de desempenho e as pendências informadas

---

**Explore** a interação entre a definição automática e a definição manual de aprovação
**Com** processos nos três modos de aprovação, decisões manuais antes e depois da correção completa e reversões de decisão
**Para** descobrir se a precedência da decisão manual é mantida em todas as ordens de execução

---

**Explore** a visibilidade do resultado e do feedback para o candidato
**Com** avaliações em correção parcial, correção concluída e consultas diretas à API pelo candidato
**Para** descobrir se pontuação, observações ou feedback vazam antes da correção completa

---

## 5. Testes Não Funcionais

| Tipo | Teste | Resultado Esperado |
|---|---|---|
| **Segurança** | Somente o avaliador responsável pelo processo pode corrigir e decidir a aprovação | Requisições de outros avaliadores são rejeitadas por falta de permissão |
| **Segurança** | O resultado só pode ser consultado pelo candidato correspondente e pelo avaliador responsável | Consultas de terceiros são rejeitadas |
| **Segurança** | Pontuação e feedback não devem ser expostos antes da correção completa | Campos ausentes nas respostas destinadas ao candidato |
| **Precisão** | O cálculo do percentual de desempenho deve ser consistente em pesos fracionados | Soma das pontuações e percentual coerentes, sem distorção de arredondamento |
| **Performance** | As requisições devem ter resposta em até 700 ms | O tempo médio de resposta em condições normais de uso deve ser de até 700 ms |

---

## 6. Automação de Testes

| ID | Condição | Resultado Esperado | Camada |
|---|---|---|---|
| 1 | Executar testes automatizados de correção automática das questões fechadas | Pontuação atribuída conforme o gabarito e o peso da questão | API |
| 2 | Executar testes automatizados de correção manual das questões abertas | Retornar os códigos de status esperados conforme a regra | API |
| 3 | Executar testes automatizados de consolidação do resultado e do percentual de desempenho | Valores calculados conforme a regra em todos os cenários | API |
| 4 | Executar testes automatizados de definição de aprovação automática e manual | Precedência da decisão manual respeitada | API |

**Arquivos de teste — API (Mocha + Supertest):**
```
test/api/us23-correcao-automatica/
test/api/us24-corrigir-abertas/
test/api/us25-resultado-total/
test/api/us26-aprovacao-automatica/
test/api/us27-aprovacao-manual/
test/api/us28-feedback-geral/
```

**Arquivos de teste — E2E (Playwright + TypeScript):**
```
playwright/specs/us24-corrigir-abertas/
playwright/specs/us25-resultado-total/
playwright/specs/us27-aprovacao-manual/
playwright/specs/us28-feedback-geral/
```

---

## 7. Mapeamento dos Dados de Teste

| Dado | Tipo | Responsável | Status |
|---|---|---|---|
| Avaliação enviada apenas com questões fechadas | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Avaliação enviada com questões abertas e fechadas | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Avaliação com correção parcial das abertas | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Avaliação com correção completa | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Processo em modo de aprovação automático | Massa de teste (seed) | QA | Criado |
| Processo em modo de aprovação manual | Massa de teste (seed) | QA | Criado |
| Processo com nota mínima definida para teste de limite | Massa de teste (seed) | QA | Criado |
| Perguntas com pesos fracionados | Massa de teste (seed) | QA | Criado |
| Segundo avaliador (teste de permissão) | Massa de teste (seed) | QA | Criado |

---

## 8. Defeitos Conhecidos

| ID | Defeito | Camada |
|---|---|---|
| — | Nenhum defeito registrado até o momento — preencher durante a execução dos testes | — |
