# Suíte E2E — Playwright

**Situação: planejada.** Ainda não implementada.

## Escopo

Os **133 casos de teste** de Camada `Web` e `Ambas` da wiki, incluindo a US-22
(Impedir cópia de conteúdo), que é 100% Web e não aparece na suíte de API.

## Desenho previsto

Projeto npm autônomo, sem nenhuma dependência de `../api`:

- `webServer` nativo do Playwright sobe a API (`api/`) e o frontend Vite (`web/`);
- `globalSetup` provisiona um banco descartável;
- o setup de massa é feito por `fetch` contra a API — sem passar pela interface —, reservando
  a UI para o comportamento que está sendo verificado;
- `env/` próprio, com `WEB_URL` e `API_URL` (a suíte de API só precisa de uma URL; esta precisa
  de duas).

## Estrutura prevista

```
e2e/
├─ package.json
├─ playwright.config.ts
├─ env/
├─ support/           # fixtures, page objects, actions
└─ specs/usNN-slug/   # nomes de pasta iguais aos da wiki
```
