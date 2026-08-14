'use strict';

/**
 * Delegador dos scripts das suites.
 *
 * Existe por causa de uma armadilha do npm: `cd <suite> && npm test` numa pasta
 * SEM package.json nao falha — o npm sobe na hierarquia, encontra o package.json
 * da raiz e executa o script de la. Uma suite ainda nao implementada acabaria
 * rodando, silenciosamente, os testes de outra.
 *
 * Aqui a existencia da suite e verificada antes, e a falha e explicita.
 *
 * Isto NAO acopla as suites entre si: e apenas um atalho de linha de comando.
 * Cada suite continua instalavel e executavel por conta propria com
 * `cd <suite> && npm ci && npm test`.
 *
 *   node executar.js <suite> [script]
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const [suite, script = 'test'] = process.argv.slice(2);

const SUITES = {
  api: 'testes de API (Mocha + Supertest)',
  e2e: 'testes de interface (Playwright)',
  perf: 'testes de performance (k6)',
  rastreabilidade: 'auditoria de cobertura',
};

if (!suite || !SUITES[suite]) {
  console.error(
    `\nUso: node executar.js <suite> [script]\n\nSuites:\n` +
      Object.entries(SUITES)
        .map(([nome, descricao]) => `  ${nome.padEnd(16)} ${descricao}`)
        .join('\n') +
      '\n'
  );
  process.exit(2);
}

const pasta = path.join(__dirname, suite);

if (!fs.existsSync(path.join(pasta, 'package.json'))) {
  console.error(
    `\nA suite "${suite}" (${SUITES[suite]}) ainda nao foi implementada.\n` +
      `Esperado: ${path.join(pasta, 'package.json')}\n\n` +
      'Consulte o README da pasta para saber o escopo previsto.\n'
  );
  process.exit(1);
}

if (!fs.existsSync(path.join(pasta, 'node_modules'))) {
  console.error(
    `\nAs dependencias da suite "${suite}" nao estao instaladas.\n\n` +
      `  cd ${suite}\n  npm ci\n`
  );
  process.exit(1);
}

const execucao = spawnSync('npm', ['run', script], {
  cwd: pasta,
  stdio: 'inherit',
  shell: true,
});

process.exit(execucao.status === null ? 1 : execucao.status);
