# Plano e Estratégia de Testes — Épico 1: Autenticação e Usuários

**User Stories:** US-01 (Acesso ao sistema), US-02 (Acessos distintos por papel), US-03 (Cadastro de usuários)

---

## 1. Épico e Estimativa Geral de Esforço em Testes

### Descrição do Épico

O Épico 1 cobre a porta de entrada do Software de Processo Avaliativo: cadastro de avaliadores e avaliados pelo administrador, acesso com credenciais válidas, bloqueio temporário por tentativas incorretas, expiração de sessão por inatividade e a separação de acessos entre os papéis. É o épico fundamental que sustenta todos os demais — a segregação de papéis definida aqui é o que preserva a integridade de todo o processo avaliativo.

### Estimativa de Esforço

| Épico | Esforço |
|---|---|
| Autenticação e Usuários | Médio-Alto |

---

## 2. User Stories e Estimativa de Esforço em Testes

| Código | Descrição | Esforço |
|---|---|---|
| US-01 | Acesso ao sistema | Médio |
| US-02 | Acessos distintos por papel | Médio-Alto |
| US-03 | Cadastro de usuários | Médio |

---

## 3. Condições de Teste e Camadas

Este documento contém as Condições de Teste derivadas das User Stories do sistema.

**Definição** — Condição de teste: um aspecto testável de um componente ou sistema que se destina a ser testado.

### US-01 — Acesso ao sistema

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Validar campos obrigatórios de acesso | Não conceder acesso | API |
| 2 | Conceder acesso a credenciais válidas previamente cadastradas | Usuário autenticado com sessão ativa | API |
| 3 | Rejeitar credenciais inválidas | Acesso negado com a mensagem "Credenciais inválidas" | API |
| 4 | Impedir temporariamente o acesso após tentativas incorretas consecutivas | Novas tentativas bloqueadas com mensagem de bloqueio temporário | API |
| 5 | Liberar novas tentativas ao término do bloqueio temporário | Acesso volta a ser concedido com credenciais válidas | API |
| 6 | Zerar a contagem de tentativas após acesso bem-sucedido | Sem bloqueio residual em tentativas posteriores | API |
| 7 | Direcionar o usuário à área correspondente ao seu papel | Área compatível com o papel do usuário | Web |
| 8 | Expirar a sessão por inatividade fora de uma avaliação em andamento | Novo acesso é exigido para prosseguir | API |
| 9 | Preservar a sessão durante avaliação em andamento conforme a regra de continuidade (US-35) | Candidato não é desconectado por inatividade | API |
| 10 | Apresentar feedback de erro e de bloqueio ao usuário | Mensagens claras na tela de acesso | Web |

### US-02 — Acessos distintos por papel

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Restringir as funções de avaliador aos usuários com esse papel | Ação impedida para os demais papéis | API |
| 2 | Restringir a resposta de avaliações aos usuários com papel de avaliado | Avaliador impedido de responder como candidato | API |
| 3 | Impedir o uso de função fora do papel por chamada direta à API | Ação impedida independentemente da interface | API |
| 4 | Impedir o acesso a recursos de outro usuário do mesmo papel | Ação impedida | API |
| 5 | Ocultar ou desabilitar na interface as funções incompatíveis com o papel | Usuário não visualiza opções que não pode executar | Web |
| 6 | Apresentar mensagem padronizada de permissão negada | "Você não tem permissão para esta ação" | Web |

### US-03 — Cadastro de usuários

| ID | Condição | Resultado Esperado | Camada |
|---:|---|---|---|
| 1 | Validar campos obrigatórios do cadastro | Não concluir o cadastro | API |
| 2 | Validar o formato dos dados informados | Não concluir o cadastro | API |
| 3 | Garantir unicidade de e-mail entre os usuários | Não permitir cadastro duplicado | API |
| 4 | Permitir a conclusão do cadastro de avaliado sem telefone | Cadastro concluído normalmente | API |
| 5 | Atribuir um único papel a cada usuário cadastrado | Usuário criado com um papel válido | API |
| 6 | Restringir o cadastro de usuários ao administrador | Ação impedida para os demais papéis | API |
| 7 | Armazenar a senha de forma segura | Hash persistido, sem retorno em respostas | API |
| 8 | Habilitar o acesso ao sistema com as credenciais recém-cadastradas | Usuário consegue entrar após o cadastro | API |
| 9 | Apresentar feedback visual para os erros de validação | Mensagem por campo no formulário | Web |

---

## 4. Missões de Teste Exploratório

**Explore** o fluxo de cadastro de usuário → primeiro acesso → direcionamento por papel
**Com** a heurística de "caminho feliz" seguida de variantes de falha em cada etapa (campo faltante, e-mail duplicado, papel trocado)
**Para** descobrir se há etapas quebradas no encadeamento entre cadastro, credenciais e área de destino

---

**Explore** o mecanismo de bloqueio temporário por tentativas incorretas
**Com** combinações de senhas erradas, acertos intercalados, tentativas simultâneas e espera pelo fim do bloqueio
**Para** descobrir se há condições de corrida ou estados inconsistentes na contagem de tentativas

---

**Explore** a segregação de acessos entre avaliador e avaliado
**Com** chamadas diretas à API usando credenciais do papel oposto, manipulação de identificadores e navegação por URL
**Para** descobrir se existe alguma função sensível acessível fora do papel previsto

---

## 5. Testes Não Funcionais

| Tipo | Teste | Resultado Esperado |
|---|---|---|
| **Segurança** | Deve utilizar tokens JWT para autenticação de usuários e controlar a expiração do token | Retornar um token JWT quando usuários ativos autenticarem e impedir que usuários com tokens inválidos ou expirados acessem recursos do sistema |
| **Segurança** | Senha deve ser armazenada como hash bcrypt e nunca retornada nas respostas | Campo de senha ausente em todas as respostas da API |
| **Segurança** | Mensagem de erro de acesso não deve revelar se o e-mail existe | Mesma mensagem genérica para usuário inexistente e senha incorreta |
| **Segurança** | Bloqueio temporário após cinco tentativas incorretas consecutivas | Acesso impedido com mensagem de bloqueio até o fim do período |
| **Segurança** | Autorização por papel deve ser aplicada no servidor, não apenas na interface | Chamadas diretas à API com papel incompatível são rejeitadas |
| **Performance** | As requisições devem ter resposta em até 700 ms | O tempo médio de resposta em condições normais de uso deve ser de até 700 ms |

---

## 6. Automação de Testes

| ID | Condição | Resultado Esperado | Camada |
|---|---|---|---|
| 1 | Executar testes automatizados de acesso ao sistema e bloqueio por tentativas | Todos os cenários devem passar com o status esperado | API |
| 2 | Executar testes automatizados de cadastro de usuários e unicidade de e-mail | Retornar os códigos de status esperados conforme a regra | API |
| 3 | Executar testes automatizados de autorização por papel em todos os recursos protegidos | Recursos fora do papel devem retornar erro de permissão | API |

**Arquivos de teste — API (Mocha + Supertest):**
```
test/api/us01-acesso/
test/api/us02-papeis/
test/api/us03-cadastro-usuarios/
```

**Arquivos de teste — E2E (Playwright + TypeScript):**
```
playwright/specs/us01-acesso/
playwright/specs/us02-papeis/
playwright/specs/us03-cadastro-usuarios/
```

---

## 7. Mapeamento dos Dados de Teste

| Dado | Tipo | Responsável | Status |
|---|---|---|---|
| Administrador inicial | Massa de teste (seed) | QA | Criado |
| Avaliador ativo | Massa de teste (seed) | QA | Criado |
| Avaliado ativo | Massa de teste (seed) | QA | Criado |
| Avaliado sem telefone | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| Usuário com tentativas incorretas acumuladas | Massa de teste (gerado em teste) | QA | Criado sob demanda |
| E-mail já cadastrado (teste de unicidade) | Massa de teste (seed) | QA | Criado |
| Credenciais inválidas (teste negativo) | Dados estáticos | QA | Criado |

---

## 8. Defeitos Conhecidos

| ID | Defeito | Camada |
|---|---|---|
| — | Nenhum defeito registrado até o momento — preencher durante a execução dos testes | — |
