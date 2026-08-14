'use strict';

/**
 * Banco efemero por execucao em container (Testcontainers).
 *
 * Vantagem sobre o provider `database`: fixa a versao do PostgreSQL, entao a
 * suite roda contra o mesmo motor em qualquer maquina. E o modo preferido no CI.
 *
 * Depende de duas coisas que podem faltar: um daemon Docker e o pacote
 * `@testcontainers/postgresql`. Ambos sao verificados em `disponivel()`, e o
 * modo `auto` simplesmente escolhe outro provider quando nao ha.
 *
 * Para habilitar:
 *   npm install --save-optional @testcontainers/postgresql
 */
const { execFile } = require('node:child_process');

const nome = 'container';

function carregarModulo() {
  try {
    return require('@testcontainers/postgresql');
  } catch {
    return null;
  }
}

function docker(argumentos, timeoutMs = 4000) {
  return new Promise((resolve) => {
    execFile('docker', argumentos, { timeout: timeoutMs }, (erro) => resolve(!erro));
  });
}

async function disponivel() {
  if (!carregarModulo()) return false;
  return docker(['info', '--format', '{{.ServerVersion}}']);
}

async function provisionar(cfg, registrar = () => {}) {
  const modulo = carregarModulo();
  if (!modulo) {
    throw new Error(
      'MODO=container exige o pacote @testcontainers/postgresql.\n' +
        'Instale com:  npm install --save-optional @testcontainers/postgresql'
    );
  }
  if (!(await docker(['info']))) {
    throw new Error(
      'MODO=container exige um daemon Docker em execucao.\n' +
        'Inicie o Docker Desktop, ou use MODO=database para provisionar no ' +
        'PostgreSQL local.'
    );
  }

  registrar(`subindo container ${cfg.imagemPostgres}...`);
  const container = await new modulo.PostgreSqlContainer(cfg.imagemPostgres)
    .withDatabase('avaliacao')
    .withUsername('avaliacao')
    .withPassword('avaliacao')
    .start();

  registrar(`container pronto na porta ${container.getPort()}`);

  return {
    provider: nome,
    databaseUrl: container.getConnectionUri(),
    descricao: `container ${cfg.imagemPostgres} na porta ${container.getPort()}`,

    async destruir() {
      try {
        await container.stop({ removeVolumes: true });
        registrar('container removido');
      } catch (erro) {
        registrar(`ATENCAO: falha ao remover o container: ${erro.message}`);
      }
    },
  };
}

module.exports = { nome, disponivel, provisionar };
