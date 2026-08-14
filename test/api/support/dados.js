'use strict';

/**
 * Geracao de identificadores unicos.
 *
 * Modulo puro, sem efeito colateral no require: e carregado tanto pela camada de
 * ambiente quanto pelos specs, inclusive durante `mocha --dry-run`.
 *
 * Toda massa criada pela suite carrega o `runId` da execucao. Isso da:
 *  - isolamento entre execucoes sobre um mesmo banco (necessario em homologacao,
 *    onde nao ha limpeza);
 *  - rastreabilidade: um registro orfao em hml denuncia de qual execucao veio.
 */

// Base36 mantem o identificador curto e valido como parte de um nome de
// database do PostgreSQL (apenas letras minusculas e digitos).
function sufixoAleatorio(tamanho) {
  let saida = '';
  while (saida.length < tamanho) {
    saida += Math.random().toString(36).slice(2);
  }
  return saida.slice(0, tamanho);
}

const runId = process.env.TEST_RUN_ID || `${Date.now().toString(36)}${sufixoAleatorio(4)}`;

let sequencia = 0;

/** Proximo numero de sequencia da execucao. */
function proximo() {
  sequencia += 1;
  return sequencia;
}

/** Sufixo unico para compor nomes legiveis: `<runId>-<n>`. */
function unico() {
  return `${runId}-${proximo()}`;
}

/**
 * E-mail unico e valido. O dominio `.test` e reservado pela RFC 2606 e nunca
 * resolve — nenhuma mensagem sai por engano caso a aplicacao ganhe envio de e-mail.
 */
function emailUnico(prefixo = 'u') {
  return `${prefixo}-${unico()}@avaliacao.test`;
}

/** Titulo unico e identificavel, para perguntas e processos. */
function tituloUnico(prefixo) {
  return `[${runId}] ${prefixo} ${proximo()}`;
}

/**
 * Data ISO deslocada em dias a partir de agora — negativo para o passado.
 *
 * Datas de teste sao sempre calculadas, nunca literais: um valor fixo em codigo
 * expira e faz a suite comecar a falhar sozinha meses depois.
 */
function emDias(dias) {
  const data = new Date(Date.now() + dias * 24 * 60 * 60 * 1000);
  return data.toISOString();
}

/** Data ISO deslocada em minutos — para janelas curtas. */
function emMinutos(minutos) {
  return new Date(Date.now() + minutos * 60 * 1000).toISOString();
}

module.exports = { runId, unico, emailUnico, tituloUnico, emDias, emMinutos };
