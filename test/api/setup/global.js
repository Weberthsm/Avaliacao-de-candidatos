'use strict';

/**
 * Global fixtures do Mocha — executam uma unica vez por execucao, antes do
 * primeiro teste e depois do ultimo.
 *
 * Sao o unico ponto com essa garantia: root hooks rodam por worker quando o
 * modo paralelo esta ligado.
 */
const ambiente = require('../ambiente');
const contexto = require('./contexto');
const { ErroDeConfiguracao } = require('./config');

let desmontando = false;

/** Ctrl+C nao pode deixar processo da API nem database orfaos. */
async function desmontarPorSinal(sinal) {
  if (desmontando) return;
  desmontando = true;
  console.log(`\n\nRecebido ${sinal} — desmontando o ambiente...`);
  await ambiente.destruir().catch(() => {});
  process.exit(130);
}

/**
 * Modo listagem.
 *
 * `mocha --dry-run` pula os testes e os hooks, mas ainda executa as global
 * fixtures — ou seja, provisionaria banco e API só para enumerar títulos. A
 * ferramenta de rastreabilidade precisa listar os testes sem nada de pé, então
 * define SOMENTE_LISTAR e o provisionamento é ignorado.
 */
const somenteListar = Boolean(process.env.SOMENTE_LISTAR);

exports.mochaGlobalSetup = async function mochaGlobalSetup() {
  if (somenteListar) return;

  process.once('SIGINT', () => desmontarPorSinal('SIGINT'));
  process.once('SIGTERM', () => desmontarPorSinal('SIGTERM'));

  let ctx;
  try {
    ctx = await ambiente.provisionar();
  } catch (erro) {
    // Erro de configuracao ja vem com instrucao acionavel; nao poluir com stack.
    if (erro instanceof ErroDeConfiguracao) {
      console.error(`\n${erro.message}\n`);
      process.exit(1);
    }
    await ambiente.destruir({ silencioso: true }).catch(() => {});
    throw erro;
  }

  contexto.definir(ctx);

  const capacidadesAtivas = ['escrita', 'banco', 'tempo', 'destrutivo']
    .filter((c) => ctx.caps.possui(c))
    .join(', ') || 'nenhuma';

  console.log(
    `\n  ambiente: ${ctx.modo}  |  ${ctx.baseUrl}  |  execucao ${ctx.runId}\n` +
      `  capacidades: ${capacidadesAtivas}\n`
  );
};

exports.mochaGlobalTeardown = async function mochaGlobalTeardown() {
  if (somenteListar || desmontando) return;
  desmontando = true;
  await ambiente.destruir();
  contexto.limpar();
};
