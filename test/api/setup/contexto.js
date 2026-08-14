'use strict';

/**
 * Contexto da execucao — preenchido pelo global setup, lido pelos specs.
 *
 * E um singleton de processo, e nao um modulo de configuracao: seu conteudo so
 * existe depois que o ambiente foi provisionado. Especs que chamarem `ctx()` no
 * momento do `require` (em vez de dentro de um hook ou teste) recebem um erro
 * explicito, e nao `undefined` silencioso.
 */
let atual = null;

function definir(contexto) {
  atual = contexto;
}

function ctx() {
  if (!atual) {
    throw new Error(
      'O contexto do ambiente ainda nao existe.\n' +
        'Ele e preenchido pelo global setup do Mocha, entao so pode ser lido de ' +
        'dentro de um hook (before/beforeEach) ou de um teste — nunca no corpo do ' +
        'modulo, que e avaliado antes.'
    );
  }
  return atual;
}

function definido() {
  return atual !== null;
}

function limpar() {
  atual = null;
}

module.exports = { definir, ctx, definido, limpar };
