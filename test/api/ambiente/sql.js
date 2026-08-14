'use strict';

/**
 * Acesso SQL ao banco sob teste.
 *
 * Existe para o que o HTTP e fisicamente incapaz de fazer: recuar relogios
 * gravados em coluna (`bloqueado_ate`, `iniciado_em`) e inspecionar colunas que
 * a API nunca devolve (`senha_hash`). Montagem de massa NAO passa por aqui —
 * ver support/factories.js.
 *
 * Indisponivel em ambientes remotos: la a capacidade `banco` e falsa e os testes
 * que dependem dela sao pulados pela guarda de capacidade.
 */
const { Client } = require('pg');

let conexao = null;
let urlAtual = null;

/** Liga o modulo ao database provisionado. Chamado uma vez pelo provider. */
function configurar(databaseUrl) {
  urlAtual = databaseUrl;
}

function disponivel() {
  return Boolean(urlAtual);
}

async function cliente() {
  if (!urlAtual) {
    throw new Error(
      'Acesso SQL indisponivel neste ambiente. O teste deveria estar marcado com @db ' +
        'para ser pulado quando a capacidade "banco" nao existe.'
    );
  }
  if (!conexao) {
    conexao = new Client({ connectionString: urlAtual });
    await conexao.connect();
  }
  return conexao;
}

/** Executa uma consulta parametrizada e devolve as linhas. */
async function consultar(texto, parametros = []) {
  const c = await cliente();
  const resultado = await c.query(texto, parametros);
  return resultado.rows;
}

/** Executa um comando parametrizado e devolve a quantidade de linhas afetadas. */
async function executar(texto, parametros = []) {
  const c = await cliente();
  const resultado = await c.query(texto, parametros);
  return resultado.rowCount;
}

/** Primeiro valor da primeira linha, ou null. */
async function escalar(texto, parametros = []) {
  const linhas = await consultar(texto, parametros);
  if (!linhas.length) return null;
  return Object.values(linhas[0])[0];
}

async function encerrar() {
  if (conexao) {
    await conexao.end().catch(() => {});
    conexao = null;
  }
}

module.exports = { configurar, disponivel, consultar, executar, escalar, encerrar };
