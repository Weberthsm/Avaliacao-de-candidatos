'use strict';

/**
 * Cliente HTTP da suite.
 *
 * Tudo passa por aqui: a URL base vem do contexto do ambiente, entao o mesmo
 * spec roda contra o ambiente local, homologacao ou producao sem alteracao.
 *
 * IMPORTANTE: nenhuma conexao e aberta no momento do `require`. O modulo e
 * carregado quando o Mocha monta a arvore de testes, muito antes de o ambiente
 * existir — e precisa continuar funcionando em `mocha --dry-run`, que a
 * ferramenta de rastreabilidade usa sem subir nada.
 */
const request = require('supertest');
const { ctx } = require('../setup/contexto');

const METODOS_DE_ESCRITA = ['post', 'put', 'patch', 'delete'];

/** Agente supertest apontado para a API sob teste. */
function api() {
  return request(ctx().baseUrl);
}

function protegerEscrita(metodo, caminho) {
  if (!ctx().somenteLeitura) return;
  if (!METODOS_DE_ESCRITA.includes(metodo)) return;
  throw new Error(
    `Bloqueado: ${metodo.toUpperCase()} ${caminho} em ambiente somente leitura.\n` +
      'Este teste altera dados e nao deveria ter sido selecionado aqui — ' +
      'marque-o com @escrita para que a guarda de capacidade o pule.'
  );
}

/**
 * Requisicao autenticada como um ator.
 *
 * Absorve o cabecalho `X-Renewed-Token`: o middleware da aplicacao reemite o
 * token a cada requisicao autenticada (sessao deslizante), e guardar o valor
 * novo mantem a sessao viva por toda a suite. Sem isso, uma execucao longa
 * comecaria a receber 401 no meio.
 */
function como(ator, opcoes = {}) {
  const montar = (metodo) => (caminho, corpo) => {
    protegerEscrita(metodo, caminho);

    let requisicao = api()[metodo](caminho);

    const token = opcoes.tokenBruto !== undefined ? opcoes.tokenBruto : ator && ator.token;
    if (token) requisicao = requisicao.set('Authorization', `Bearer ${token}`);
    if (corpo !== undefined) requisicao = requisicao.send(corpo);

    return requisicao.then((resposta) => {
      const renovado = resposta.headers['x-renewed-token'];
      if (renovado && ator && !opcoes.semRenovacao) ator.token = renovado;
      return resposta;
    });
  };

  return {
    get: montar('get'),
    post: montar('post'),
    put: montar('put'),
    patch: montar('patch'),
    delete: montar('delete'),
    /** Requisicao com um token arbitrario (expirado, adulterado, ausente). */
    comToken: (tokenBruto) => como(ator, { ...opcoes, tokenBruto }),
    /** Nao atualiza o token do ator com o valor renovado. */
    semRenovacao: () => como(ator, { ...opcoes, semRenovacao: true }),
  };
}

/** Requisicao sem cabecalho de autenticacao. */
function anonimo() {
  return como(null);
}

module.exports = { api, como, anonimo };
