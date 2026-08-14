# Suíte de Performance — k6

**Situação: planejada.** Ainda não implementada.

## Escopo

Carga sobre os endpoints críticos do fluxo avaliativo:

| Endpoint | Por quê |
|---|---|
| `POST /auth/login` | bcrypt no caminho quente; porta de entrada de todos os usuários |
| `POST /attempts` | início simultâneo de prova por turma inteira |
| `PUT /answers` | salvamento automático — o endpoint de maior frequência durante a prova |
| `GET /attempts/:id` | polling do cronômetro |

O plano de teste do Épico 1 fixa um NFR de **700 ms** de tempo de resposta, que vira o
`threshold` dos cenários.

## Por que fica fora dos projetos npm

O k6 não é Node: é um binário Go com runtime JavaScript próprio, que **não resolve
`node_modules`**. Os scripts precisam ser auto-contidos. Configuração entra por variável de
ambiente:

```bash
k6 run -e BASE_URL=http://localhost:3000 -e ADMIN_PASSWORD=... cenarios/smoke.js
```

## Estrutura prevista

```
perf/
├─ env/
├─ lib/         # helpers auto-contidos (sem import de node_modules)
└─ cenarios/    # smoke.js, carga.js, estresse.js
```
