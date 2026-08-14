'use strict';

/**
 * Configuracao do Mocha da suite de API.
 *
 * A ordem dos `require` importa:
 *   1. setup/global.js     exporta mochaGlobalSetup/mochaGlobalTeardown (executam uma vez)
 *   2. setup/root-hooks.js exporta mochaHooks (guarda por capacidade em cada teste)
 */
module.exports = {
  spec: ['specs/**/*.spec.js'],
  require: ['./setup/global.js', './setup/root-hooks.js'],

  // O provisionamento do ambiente tem watchdog proprio; este timeout vale por teste.
  timeout: 30000,
  slow: 2000,

  // Retry corrompe testes com estado: um teste de bloqueio que roda duas vezes
  // acumula tentativas de login e produz verde falso ou vermelho enganoso.
  retries: 0,

  // O contexto do ambiente vive num singleton de processo, que nao cruza a
  // fronteira dos workers do modo paralelo.
  parallel: false,

  color: true,
  reporter: 'spec',

  // As opcoes do mochawesome ficam no script `test:report`, via
  // --reporter-option. Declaradas aqui elas sao ignoradas quando o reporter e
  // trocado pela linha de comando, e o relatorio cai no diretorio padrao sem
  // aviso nenhum.
};
