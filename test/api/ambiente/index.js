'use strict';

/**
 * Orquestra o ambiente de teste.
 *
 * Nos modos gerenciados a sequencia e sempre a mesma, independente de quem
 * fornece o banco:
 *
 *   1. provisiona o banco descartavel (provider database ou container)
 *   2. prisma migrate deploy      — o mesmo DDL que vai para producao
 *   3. seed                       — cria apenas o administrador
 *   4. sobe a API numa porta livre, apontada para o banco recem-criado
 *   5. aguarda prontidao real     — /health e login do administrador
 *   6. asserta a fiacao           — confirma que a API grava NO banco provisionado
 *
 * No modo remoto nada disso acontece: a URL vem da configuracao.
 */
const path = require('path');
const capacidades = require('./capacidades');
const sql = require('./sql');
const prontidao = require('./prontidao');
const { portaLivre, subirApi, matar, executarComando } = require('./processo-api');
const { runId } = require('../support/dados');

const PROVIDERS = {
  database: require('./provider-database'),
  container: require('./provider-container'),
};

let estado = null;

function agora() {
  return new Date().toISOString().slice(11, 19);
}

function criarRegistrador(silencioso) {
  return (mensagem) => {
    if (!silencioso) console.log(`  [ambiente ${agora()}] ${mensagem}`);
  };
}

/** Resolve o modo `auto` para um provider concreto. */
async function escolherProvider(cfg, registrar) {
  if (cfg.modo === 'database' || cfg.modo === 'container') {
    return PROVIDERS[cfg.modo];
  }

  // auto: container é preferível (fixa a versão do PostgreSQL), database é o
  // que quase sempre está disponível.
  if (await PROVIDERS.container.disponivel(cfg)) {
    registrar('modo auto: Docker disponivel, usando container');
    return PROVIDERS.container;
  }
  if (await PROVIDERS.database.disponivel(cfg)) {
    registrar('modo auto: usando o PostgreSQL local (Docker indisponivel)');
    return PROVIDERS.database;
  }

  throw new Error(
    'Nenhum provider de banco disponivel.\n' +
      `  container: exige Docker em execucao e o pacote @testcontainers/postgresql\n` +
      `  database:  exige um PostgreSQL acessivel em DB_ADMIN_URL (${cfg.dbAdminUrl})\n` +
      'Verifique um dos dois, ou aponte a suite para uma API ja no ar com MODO=remote.'
  );
}

/**
 * Confirma que a API que responde no baseUrl grava no banco que a suite
 * provisionou.
 *
 * Sem esta checagem, um DATABASE_URL que nao chegou ao processo filho faz a
 * aplicacao cair no `.env` dela e conversar com o banco de desenvolvimento. A
 * suite passaria — contra o alvo errado, apagando e criando dados reais.
 * Custa cerca de 200ms.
 */
async function assertarFiacao(baseUrl, admin, registrar) {
  const email = `canario-${runId}@avaliacao.test`;

  const login = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: admin.email, senha: admin.senha }),
  });
  const { accessToken } = await login.json();

  const criacao = await fetch(`${baseUrl}/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      nome: 'Canario da suite',
      email,
      senha: 'Canario@123',
      perfil: 'AVALIADO',
    }),
  });

  if (criacao.status !== 201) {
    throw new Error(
      `Asserção de fiacao: POST /users respondeu ${criacao.status} ao criar o canario. ` +
        `Esperado 201.\n${JSON.stringify(await criacao.json())}`
    );
  }

  const encontrados = await sql.escalar(
    'SELECT count(*)::int FROM usuarios WHERE email = $1',
    [email]
  );

  if (encontrados !== 1) {
    throw new Error(
      'Asserção de fiacao FALHOU: a API aceitou criar um usuario, mas ele nao esta ' +
        'no banco que a suite provisionou.\n' +
        'A aplicacao esta gravando em OUTRO banco — provavelmente o de desenvolvimento, ' +
        'porque DATABASE_URL nao chegou ao processo.\n' +
        'Os testes foram interrompidos para nao alterar dados fora do ambiente de teste.'
    );
  }

  await sql.executar('DELETE FROM usuarios WHERE email = $1', [email]);
  registrar('fiacao confirmada: a API grava no banco provisionado');
}

async function provisionar({ silencioso = false } = {}) {
  if (estado) return estado.contexto;

  const cfg = require('../setup/config').carregar();
  const registrar = criarRegistrador(silencioso);

  // ----- Modo remoto: nada a provisionar -------------------------------------
  if (cfg.modo === 'remote') {
    registrar(`ambiente remoto: ${cfg.baseUrl}`);
    const contexto = {
      runId,
      baseUrl: cfg.baseUrl,
      modo: 'remote',
      descricao: `API remota em ${cfg.baseUrl}`,
      somenteLeitura: cfg.somenteLeitura,
      admin: { email: cfg.adminEmail, senha: cfg.adminSenha },
      caps: capacidades.criar('remote', cfg.somenteLeitura),
      timeoutHttpMs: cfg.timeoutHttpMs,
    };
    await prontidao.aguardar({
      baseUrl: cfg.baseUrl,
      admin: contexto.admin,
      limiteMs: cfg.timeoutHttpMs,
    });
    estado = { contexto, banco: null, api: null };
    return contexto;
  }

  // ----- Modos gerenciados ---------------------------------------------------
  const provider = await escolherProvider(cfg, registrar);
  const banco = await provider.provisionar(cfg, registrar);
  estado = { contexto: null, banco, api: null };

  const envBanco = { DATABASE_URL: banco.databaseUrl };

  registrar('aplicando migrations...');
  await executarComando('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: cfg.apiDir,
    env: envBanco,
    descricao: 'prisma migrate deploy',
  });

  registrar('executando o seed...');
  await executarComando('npm', ['run', 'prisma:seed'], {
    cwd: cfg.apiDir,
    env: {
      ...envBanco,
      ADMIN_EMAIL: cfg.adminEmail,
      ADMIN_PASSWORD: cfg.adminSenha,
      ADMIN_NAME: 'Administrador',
    },
    descricao: 'seed do administrador',
  });

  sql.configurar(banco.databaseUrl);

  const porta = await portaLivre();
  const baseUrl = `http://127.0.0.1:${porta}`;

  // Segredos proprios da execucao: um token emitido aqui nao vale em nenhum
  // outro ambiente, nem numa execucao seguinte. Ficam no contexto porque o
  // teste de expiracao de sessao precisa forjar um token vencido — e esperar
  // 30 minutos de relogio real nao e alternativa. E caixa-cinza declarada,
  // possivel apenas nos modos gerenciados.
  const jwtSecret = `suite-${runId}`;
  const jwtRefreshSecret = `suite-refresh-${runId}`;

  registrar(`subindo a API na porta ${porta}...`);
  const api = subirApi({
    apiDir: cfg.apiDir,
    env: {
      ...envBanco,
      PORT: String(porta),
      NODE_ENV: 'test',
      JWT_SECRET: jwtSecret,
      JWT_REFRESH_SECRET: jwtRefreshSecret,
      // Mantidos iguais aos de producao de proposito: a instancia principal
      // testa a configuracao real. Ajustes de tempo, quando necessarios,
      // sobem numa instancia separada.
      JWT_EXPIRES_IN: '30m',
      JWT_REFRESH_EXPIRES_IN: '7d',
      MAX_LOGIN_ATTEMPTS: '5',
      LOCKOUT_MINUTES: '15',
      ADMIN_EMAIL: cfg.adminEmail,
      ADMIN_PASSWORD: cfg.adminSenha,
    },
  });
  estado.api = api;

  await prontidao.aguardar({
    baseUrl,
    admin: { email: cfg.adminEmail, senha: cfg.adminSenha },
    diagnostico: () => api.log(40),
    saidaPrematura: () => api.saida(),
  });
  registrar('API pronta');

  const contexto = {
    runId,
    baseUrl,
    modo: provider.nome,
    descricao: banco.descricao,
    somenteLeitura: false,
    admin: { email: cfg.adminEmail, senha: cfg.adminSenha },
    caps: capacidades.criar(provider.nome, false),
    timeoutHttpMs: cfg.timeoutHttpMs,
    apiDir: cfg.apiDir,
    databaseUrl: banco.databaseUrl,
    jwtSecret,
    jwtRefreshSecret,
  };

  await assertarFiacao(baseUrl, contexto.admin, registrar);

  estado.contexto = contexto;
  return contexto;
}

/** Desmonta na ordem inversa. Cada passo isolado: falha em um nao impede os outros. */
async function destruir({ silencioso = false } = {}) {
  if (!estado) return;
  const registrar = criarRegistrador(silencioso);
  const { api, banco } = estado;
  estado = null;

  try {
    await sql.encerrar();
  } catch { /* nada a fazer */ }

  try {
    if (api) {
      await matar(api);
      registrar('API encerrada');
    }
  } catch (erro) {
    registrar(`ATENCAO: falha ao encerrar a API: ${erro.message}`);
  }

  try {
    if (banco) await banco.destruir();
  } catch (erro) {
    registrar(`ATENCAO: falha ao remover o banco: ${erro.message}`);
  }
}

module.exports = { provisionar, destruir };
