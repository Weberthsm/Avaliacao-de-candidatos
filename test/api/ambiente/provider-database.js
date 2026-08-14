'use strict';

/**
 * Banco efemero por execucao usando o PostgreSQL ja instalado.
 *
 * `CREATE DATABASE <prefixo>_<runId>` no inicio, `DROP DATABASE` no fim. Entrega
 * o mesmo isolamento de um container descartavel sem exigir Docker, e custa menos
 * (nao ha imagem para baixar nem processo para inicializar).
 *
 * O database de desenvolvimento nunca e tocado: a suite so fala com o database
 * que ela mesma criou.
 */
const { Client } = require('pg');
const { runId } = require('../support/dados');

const nome = 'database';

function urlDoDatabase(urlAdmin, nomeDatabase) {
  const url = new URL(urlAdmin);
  url.pathname = `/${nomeDatabase}`;
  return url.toString();
}

/** O modo `auto` so escolhe este provider se houver um servidor acessivel. */
async function disponivel(cfg) {
  if (!cfg.dbAdminUrl) return false;
  const c = new Client({ connectionString: cfg.dbAdminUrl, connectionTimeoutMillis: 3000 });
  try {
    await c.connect();
    return true;
  } catch {
    return false;
  } finally {
    await c.end().catch(() => {});
  }
}

async function provisionar(cfg, registrar = () => {}) {
  const nomeDatabase = `${cfg.dbPrefixo}_${runId}`;
  const admin = new Client({ connectionString: cfg.dbAdminUrl });

  try {
    await admin.connect();
  } catch (erro) {
    throw new Error(
      `Nao foi possivel conectar ao PostgreSQL para provisionar o banco de teste.\n` +
        `DB_ADMIN_URL: ${cfg.dbAdminUrl}\n` +
        `Erro: ${erro.message}\n` +
        `Verifique se o servico esta no ar e se as credenciais estao corretas.`
    );
  }

  try {
    // Aspas duplas: o nome comeca com prefixo mas termina em base36, que pode
    // iniciar por digito depois do underline.
    await admin.query(`CREATE DATABASE "${nomeDatabase}"`);
    registrar(`database criado: ${nomeDatabase}`);
  } catch (erro) {
    if (erro.code === '42501') {
      throw new Error(
        `O usuario do banco nao tem permissao para criar databases.\n` +
          `Conceda com:  ALTER ROLE <usuario> CREATEDB;\n` +
          `Ou aponte DB_ADMIN_URL para um usuario que ja tenha essa permissao.\n` +
          `DB_ADMIN_URL atual: ${cfg.dbAdminUrl}`
      );
    }
    throw new Error(
      `Falha ao criar o database de teste "${nomeDatabase}": ${erro.message}`
    );
  } finally {
    await admin.end().catch(() => {});
  }

  return {
    provider: nome,
    databaseUrl: urlDoDatabase(cfg.dbAdminUrl, nomeDatabase),
    descricao: `PostgreSQL local, database ${nomeDatabase}`,

    async destruir() {
      const faxina = new Client({ connectionString: cfg.dbAdminUrl });
      try {
        await faxina.connect();
        // FORCE derruba conexoes remanescentes (PostgreSQL 13+). A API ja foi
        // encerrada antes daqui; isto e rede de seguranca.
        await faxina.query(`DROP DATABASE IF EXISTS "${nomeDatabase}" WITH (FORCE)`);
        registrar(`database removido: ${nomeDatabase}`);
      } catch (erro) {
        // Nao propaga: falhar na limpeza nao pode mascarar o resultado dos testes.
        registrar(
          `ATENCAO: nao foi possivel remover o database "${nomeDatabase}": ${erro.message}`
        );
      } finally {
        await faxina.end().catch(() => {});
      }
    },
  };
}

module.exports = { nome, disponivel, provisionar };
