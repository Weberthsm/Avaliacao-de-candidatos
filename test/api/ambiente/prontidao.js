'use strict';

/**
 * Espera a aplicacao ficar realmente pronta.
 *
 * `GET /health` nao serve sozinho: o endpoint responde `{status:'ok'}` sem tocar
 * o banco (src/health/health.controller.ts). Um processo no ar mas sem conexao
 * com o PostgreSQL passaria nesse teste e quebraria no primeiro spec, com um
 * erro que parece defeito de teste.
 *
 * Por isso a verificacao tem dois degraus:
 *   1. GET /health          — o processo subiu e o Nest esta roteando
 *   2. POST /auth/login     — Prisma conectado + migrations aplicadas + seed presente
 *
 * O login usa a senha CORRETA de proposito. Sondar com senha errada incrementaria
 * `tentativas_falhas` do administrador e, com cinco tentativas, bloquearia a conta
 * usada por toda a suite.
 */

class FalhaDeProntidao extends Error {
  constructor(mensagem) {
    super(mensagem);
    this.name = 'FalhaDeProntidao';
  }
}

function dormir(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pedir(url, opcoes = {}, timeoutMs = 5000) {
  const controlador = new AbortController();
  const alarme = setTimeout(() => controlador.abort(), timeoutMs);
  try {
    const resposta = await fetch(url, { ...opcoes, signal: controlador.signal });
    let corpo = null;
    try {
      corpo = await resposta.json();
    } catch {
      corpo = null;
    }
    return { status: resposta.status, corpo };
  } finally {
    clearTimeout(alarme);
  }
}

/**
 * @param {object} opcoes
 * @param {string} opcoes.baseUrl
 * @param {{email: string, senha: string}} opcoes.admin
 * @param {() => string} [opcoes.diagnostico] linhas de log da API, se houver
 * @param {() => object|null} [opcoes.saidaPrematura] informa se o processo morreu
 */
async function aguardar({
  baseUrl,
  admin,
  diagnostico = () => '',
  saidaPrematura = () => null,
  limiteMs = 60000,
}) {
  const limite = Date.now() + limiteMs;

  const contexto = () => {
    const log = diagnostico();
    return log ? `\n--- ultimas linhas da API ---\n${log}` : '';
  };

  const conferirMorte = () => {
    const saida = saidaPrematura();
    if (saida) {
      throw new FalhaDeProntidao(
        `A API encerrou antes de ficar pronta (codigo ${saida.codigo}, sinal ${saida.sinal}).` +
          contexto()
      );
    }
  };

  // Degrau 1 — processo no ar.
  let ultimoErro = 'nenhuma resposta';
  while (Date.now() < limite) {
    conferirMorte();
    try {
      const r = await pedir(`${baseUrl}/health`);
      if (r.status === 200) break;
      ultimoErro = `GET /health respondeu ${r.status}`;
    } catch (erro) {
      ultimoErro = erro.message;
    }
    await dormir(250);
  }
  if (Date.now() >= limite) {
    throw new FalhaDeProntidao(
      `A API nao respondeu em ${baseUrl}/health dentro de ${limiteMs}ms (${ultimoErro}).` +
        contexto()
    );
  }

  // Degrau 2 — banco conectado, migrations aplicadas, seed presente.
  while (Date.now() < limite) {
    conferirMorte();
    try {
      const r = await pedir(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: admin.email, senha: admin.senha }),
      });

      if (r.status === 200 && r.corpo && r.corpo.accessToken) return r.corpo;

      if (r.status === 401) {
        // 401 nunca vira 200 sozinho: seed ausente ou senha divergente.
        throw new FalhaDeProntidao(
          `A API esta no ar, mas recusou as credenciais do administrador ` +
            `(${admin.email}).\n` +
            `Verifique se o seed foi executado e se ADMIN_EMAIL/ADMIN_PASSWORD ` +
            `da suite batem com os da aplicacao.` +
            contexto()
        );
      }

      ultimoErro = `POST /auth/login respondeu ${r.status}`;
      if (r.status >= 500) {
        ultimoErro += ' — provavel falha de conexao com o banco';
      }
    } catch (erro) {
      if (erro instanceof FalhaDeProntidao) throw erro;
      ultimoErro = erro.message;
    }
    await dormir(500);
  }

  throw new FalhaDeProntidao(
    `A API subiu, mas nao ficou operacional dentro de ${limiteMs}ms (${ultimoErro}).` +
      contexto()
  );
}

module.exports = { aguardar, FalhaDeProntidao };
