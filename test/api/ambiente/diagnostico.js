'use strict';

/**
 * Verificacao isolada do ambiente, sem executar nenhum teste.
 *
 * Provisiona tudo, imprime o que foi montado e desmonta. Use quando a suite
 * falhar no arranque e voce precisar saber se o problema esta na infraestrutura
 * ou nos specs.
 *
 *   npm run diagnostico
 */
const ambiente = require('./index');
const sql = require('./sql');

async function principal() {
  const inicio = Date.now();
  console.log('\nVerificando o ambiente de teste...\n');

  let contexto;
  try {
    contexto = await ambiente.provisionar();
  } catch (erro) {
    console.error(`\nFALHOU\n\n${erro.message}\n`);
    await ambiente.destruir({ silencioso: true }).catch(() => {});
    process.exit(1);
  }

  const linhas = [
    ['Modo', contexto.modo],
    ['Identificador da execucao', contexto.runId],
    ['URL da API', contexto.baseUrl],
    ['Banco', contexto.descricao],
    ['Somente leitura', contexto.somenteLeitura ? 'sim' : 'nao'],
  ];

  for (const capacidade of ['escrita', 'banco', 'tempo', 'destrutivo']) {
    linhas.push([
      `Capacidade: ${capacidade}`,
      contexto.caps.possui(capacidade) ? 'sim' : 'nao',
    ]);
  }

  if (contexto.caps.possui('banco')) {
    const usuarios = await sql.escalar('SELECT count(*)::int FROM usuarios');
    const tabelas = await sql.escalar(
      "SELECT count(*)::int FROM information_schema.tables WHERE table_schema = 'public'"
    );
    linhas.push(['Tabelas no schema public', String(tabelas)]);
    linhas.push(['Usuarios apos o seed', String(usuarios)]);
  }

  const largura = Math.max(...linhas.map(([r]) => r.length));
  console.log();
  for (const [rotulo, valor] of linhas) {
    console.log(`  ${rotulo.padEnd(largura)}  ${valor}`);
  }

  console.log('\nDesmontando...');
  await ambiente.destruir();
  console.log(`\nAmbiente verificado com sucesso em ${((Date.now() - inicio) / 1000).toFixed(1)}s.\n`);
}

principal().catch(async (erro) => {
  console.error(`\nFALHOU\n\n${erro.stack || erro.message}\n`);
  await ambiente.destruir({ silencioso: true }).catch(() => {});
  process.exit(1);
});
