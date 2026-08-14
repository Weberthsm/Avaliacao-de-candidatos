'use strict';

/**
 * Auditoria de cobertura — ferramenta sob demanda.
 *
 * Responde a uma pergunta que nenhum relatório de execução responde: quais casos
 * de teste da wiki ainda NÃO têm teste. Um teste que não existe não aparece em
 * lugar nenhum; só o cruzamento com a especificação revela a lacuna.
 *
 * Não roda em CI de propósito. A wiki é um repositório à parte, editável pelo
 * navegador do GitHub — torná-la dependência de build faria um ajuste de
 * formatação quebrar o pipeline da aplicação.
 *
 * Uso:
 *   node verificar-cobertura.js                  todas as fases
 *   node verificar-cobertura.js --fase 1         só o escopo da fase 1
 *   node verificar-cobertura.js --camada web     audita a suíte de interface
 *   WIKI_DIR=... node verificar-cobertura.js     wiki em outro caminho
 *
 * Dependência unidirecional: esta ferramenta conhece as suítes; nenhuma suíte a
 * conhece. Pode ser apagada sem efeito sobre os testes.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const RAIZ = __dirname;
const TEST_DIR = path.resolve(RAIZ, '..');
const WIKI_DIR =
  process.env.WIKI_DIR || 'C:\\Projetos\\wiki\\Avaliacao-de-candidatos.wiki';

/** Escopo de cada fase do plano de automação. */
const FASES = {
  1: ['US-01', 'US-02', 'US-03'],
  2: ['US-04', 'US-05', 'US-06', 'US-07'],
  3: ['US-08', 'US-09', 'US-10', 'US-11'],
  4: ['US-13', 'US-14', 'US-15', 'US-16', 'US-17', 'US-19', 'US-21'],
  5: ['US-23', 'US-24', 'US-25', 'US-26', 'US-27', 'US-28', 'US-29', 'US-30'],
  6: ['US-12', 'US-31', 'US-32', 'US-33', 'US-34'],
  7: ['US-18', 'US-20', 'US-35'],
};

/** Suítes auditáveis: como coletar os testes de cada uma. */
const SUITES = {
  api: {
    pasta: 'api',
    camadas: ['API', 'Ambas'],
    coletar: coletarMocha,
  },
  web: {
    pasta: 'e2e',
    camadas: ['Web', 'Ambas'],
    coletar: coletarPlaywright,
  },
};

// ---------------------------------------------------------------------------
// Argumentos
// ---------------------------------------------------------------------------
function lerArgumentos(argv) {
  const opcoes = { fase: null, camada: 'api' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--fase') opcoes.fase = Number(argv[i + 1]);
    if (argv[i] === '--camada') opcoes.camada = String(argv[i + 1]).toLowerCase();
  }
  return opcoes;
}

// ---------------------------------------------------------------------------
// 1. Esperado — casos de teste declarados na wiki
// ---------------------------------------------------------------------------
function lerWiki(camadasAceitas) {
  if (!fs.existsSync(WIKI_DIR)) {
    console.error(
      `\nA wiki não foi encontrada em:\n  ${WIKI_DIR}\n\n` +
        'Clone-a ou informe o caminho:\n' +
        '  git clone https://github.com/Weberthsm/Avaliacao-de-candidatos.wiki.git\n' +
        '  WIKI_DIR=<caminho> node verificar-cobertura.js\n\n' +
        'Nenhuma suíte de teste depende da wiki para rodar — apenas esta auditoria.\n'
    );
    process.exit(2);
  }

  const arquivos = fs
    .readdirSync(WIKI_DIR)
    .filter((f) => /^US\d{2}-.*\.md$/.test(f))
    .sort();

  const casos = [];
  for (const arquivo of arquivos) {
    const us = `US-${arquivo.match(/^US(\d{2})/)[1]}`;
    const conteudo = fs.readFileSync(path.join(WIKI_DIR, arquivo), 'utf8');

    // A seção de casos de teste vai até o próximo cabeçalho de nível 2.
    const secao = conteudo.split('## Casos de Teste')[1];
    if (!secao) continue;
    const tabela = secao.split(/\n## /)[0];

    for (const linha of tabela.split('\n')) {
      const campos = linha.match(
        /^\|\s*(TC\d{2})\s*\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|/
      );
      if (!campos) continue;

      const [, tc, titulo, tipo, camada, cts] = campos.map((c) => c.trim());
      if (!camadasAceitas.includes(camada)) continue;

      casos.push({
        chave: `${us}/${tc}`,
        us,
        tc,
        titulo,
        tipo,
        camada,
        cts,
        arquivo,
      });
    }
  }
  return casos;
}

// ---------------------------------------------------------------------------
// 2. Realizado — testes que existem hoje
// ---------------------------------------------------------------------------
const PADRAO_CHAVE = /\[(US-\d{2})\/(TC\d{2})\]/;

function coletarMocha(pasta) {
  // `--dry-run` pula testes e hooks, mas AINDA executa as global fixtures do
  // Mocha — sem SOMENTE_LISTAR a suíte provisionaria banco e API só para
  // enumerar títulos. O relatório vai para arquivo porque o stdout carrega
  // também as mensagens da suíte.
  const arquivoSaida = path.join(RAIZ, 'reports', '.listagem-mocha.json');
  fs.mkdirSync(path.dirname(arquivoSaida), { recursive: true });

  const execucao = spawnSync(
    'npx',
    ['mocha', '--dry-run', '--reporter', 'json', '--reporter-option', `output=${arquivoSaida}`],
    {
      cwd: pasta,
      shell: true,
      encoding: 'utf8',
      env: { ...process.env, SOMENTE_LISTAR: '1' },
      maxBuffer: 64 * 1024 * 1024,
    }
  );

  if (!fs.existsSync(arquivoSaida)) {
    throw new Error(
      `Não foi possível coletar os testes de ${pasta}.\n` +
        `${(execucao.stderr || execucao.stdout || '').slice(-1500)}`
    );
  }

  const relatorio = JSON.parse(fs.readFileSync(arquivoSaida, 'utf8'));
  fs.unlinkSync(arquivoSaida);
  const todos = [
    ...(relatorio.tests || []),
    ...(relatorio.pending || []),
    ...(relatorio.passes || []),
    ...(relatorio.failures || []),
  ];

  const titulos = new Set(todos.map((t) => t.fullTitle).filter(Boolean));
  return [...titulos].map((fullTitle) => ({
    fullTitle,
    pendente: (relatorio.pending || []).some((p) => p.fullTitle === fullTitle),
  }));
}

function coletarPlaywright(pasta) {
  const execucao = spawnSync('npx', ['playwright', 'test', '--list', '--reporter', 'json'], {
    cwd: pasta,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });

  const saida = execucao.stdout || '';
  const inicio = saida.indexOf('{');
  if (inicio === -1) return [];

  const relatorio = JSON.parse(saida.slice(inicio));
  const titulos = [];
  const percorrer = (suites = []) => {
    for (const suite of suites) {
      for (const spec of suite.specs || []) titulos.push({ fullTitle: spec.title, pendente: false });
      percorrer(suite.suites);
    }
  };
  percorrer(relatorio.suites);
  return titulos;
}

// ---------------------------------------------------------------------------
// 3. Cruzamento
// ---------------------------------------------------------------------------
function cruzar(esperados, coletados, foraDeEscopo, filtroUS) {
  const porChave = new Map();
  const semChave = [];

  for (const teste of coletados) {
    const achado = teste.fullTitle.match(PADRAO_CHAVE);
    if (!achado) {
      semChave.push(teste.fullTitle);
      continue;
    }
    const chave = `${achado[1]}/${achado[2]}`;
    if (!porChave.has(chave)) porChave.set(chave, []);
    porChave.get(chave).push(teste);
  }

  const escopo = filtroUS
    ? esperados.filter((e) => filtroUS.includes(e.us))
    : esperados;

  const linhas = escopo.map((caso) => {
    const ocorrencias = porChave.get(caso.chave) || [];
    let situacao;

    if (foraDeEscopo.has(caso.chave)) situacao = 'FORA_DE_ESCOPO';
    else if (!ocorrencias.length) situacao = 'FALTANDO';
    else if (ocorrencias.length > 1) situacao = 'DUPLICADO';
    else if (ocorrencias[0].pendente) situacao = 'PENDENTE';
    else situacao = 'COBERTO';

    return {
      ...caso,
      situacao,
      ocorrencias: ocorrencias.length,
      motivo: foraDeEscopo.get(caso.chave) || '',
    };
  });

  // Testes cujo identificador não existe na wiki: erro de digitação ou caso
  // inventado. Nunca é aviso.
  const conhecidas = new Set(esperados.map((e) => e.chave));
  const orfas = [...porChave.keys()].filter((c) => !conhecidas.has(c));

  return { linhas, orfas, semChave };
}

// ---------------------------------------------------------------------------
// 4. Relatório
// ---------------------------------------------------------------------------
function montarRelatorio(linhas, orfas, semChave, contexto) {
  const total = linhas.length;
  const por = (s) => linhas.filter((l) => l.situacao === s).length;
  const cobertos = por('COBERTO');
  const percentual = total ? ((cobertos / total) * 100).toFixed(1) : '0.0';

  const md = [];
  md.push('# Cobertura dos casos de teste\n');
  md.push(`Suíte auditada: **${contexto.camada}**  `);
  md.push(`Escopo: **${contexto.escopo}**  `);
  md.push(`Wiki: \`${WIKI_DIR}\`\n`);

  md.push('## Resumo\n');
  md.push('| Situação | Casos |');
  md.push('|---|---:|');
  md.push(`| Coberto | ${cobertos} |`);
  md.push(`| Faltando | ${por('FALTANDO')} |`);
  md.push(`| Duplicado | ${por('DUPLICADO')} |`);
  md.push(`| Pendente (skip) | ${por('PENDENTE')} |`);
  md.push(`| Fora de escopo | ${por('FORA_DE_ESCOPO')} |`);
  md.push(`| **Total** | **${total}** |`);
  md.push(`\nCobertura: **${percentual}%**\n`);

  md.push('## Por User Story\n');
  md.push('| US | Casos | Cobertos | Faltando |');
  md.push('|---|---:|---:|---:|');
  const porUS = [...new Set(linhas.map((l) => l.us))].sort();
  for (const us of porUS) {
    const doUS = linhas.filter((l) => l.us === us);
    md.push(
      `| ${us} | ${doUS.length} | ${doUS.filter((l) => l.situacao === 'COBERTO').length} ` +
        `| ${doUS.filter((l) => l.situacao === 'FALTANDO').length} |`
    );
  }

  md.push('\n## Por tipo\n');
  md.push('| Tipo | Casos | Cobertos |');
  md.push('|---|---:|---:|');
  for (const tipo of ['Positivo', 'Negativo', 'Borda', 'Permissão']) {
    const doTipo = linhas.filter((l) => l.tipo === tipo);
    if (!doTipo.length) continue;
    md.push(
      `| ${tipo} | ${doTipo.length} | ${doTipo.filter((l) => l.situacao === 'COBERTO').length} |`
    );
  }

  const pendencias = linhas.filter((l) => l.situacao !== 'COBERTO');
  if (pendencias.length) {
    md.push('\n## Casos sem cobertura\n');
    md.push('| Caso | Título | Tipo | Situação | Observação |');
    md.push('|---|---|---|---|---|');
    for (const l of pendencias) {
      md.push(`| ${l.chave} | ${l.titulo} | ${l.tipo} | ${l.situacao} | ${l.motivo} |`);
    }
  }

  if (orfas.length) {
    md.push('\n## Identificadores sem caso correspondente na wiki\n');
    md.push('Provável erro de digitação no título do teste.\n');
    for (const chave of orfas) md.push(`- \`${chave}\``);
  }

  if (semChave.length) {
    md.push('\n## Testes sem identificador de caso\n');
    md.push(
      'Não são rastreáveis. Aceitável para verificações auxiliares; ' +
        'se cobrem um caso da wiki, adicione o identificador ao título.\n'
    );
    for (const t of semChave.slice(0, 30)) md.push(`- ${t}`);
    if (semChave.length > 30) md.push(`- ...e mais ${semChave.length - 30}`);
  }

  return md.join('\n');
}

// ---------------------------------------------------------------------------
function principal() {
  const opcoes = lerArgumentos(process.argv.slice(2));
  const suite = SUITES[opcoes.camada];

  if (!suite) {
    console.error(`Suíte desconhecida: ${opcoes.camada}. Use "api" ou "web".`);
    process.exit(2);
  }

  const pastaSuite = path.join(TEST_DIR, suite.pasta);
  if (!fs.existsSync(path.join(pastaSuite, 'package.json'))) {
    console.error(
      `\nA suíte "${opcoes.camada}" ainda não existe em ${pastaSuite}.\n` +
        'Nada a auditar.\n'
    );
    process.exit(0);
  }

  const filtroUS = opcoes.fase ? FASES[opcoes.fase] : null;
  if (opcoes.fase && !filtroUS) {
    console.error(`Fase desconhecida: ${opcoes.fase}. Use de 1 a 7.`);
    process.exit(2);
  }

  const esperados = lerWiki(suite.camadas);
  const coletados = suite.coletar(pastaSuite);

  const foraDeEscopo = new Map(
    JSON.parse(fs.readFileSync(path.join(RAIZ, 'fora-de-escopo.json'), 'utf8'))
      .filter((e) => e.chave)
      .map((e) => [e.chave, e.motivo || 'sem motivo declarado'])
  );

  const { linhas, orfas, semChave } = cruzar(esperados, coletados, foraDeEscopo, filtroUS);

  const contexto = {
    camada: opcoes.camada,
    escopo: opcoes.fase ? `fase ${opcoes.fase} (${filtroUS.join(', ')})` : 'todas as fases',
  };

  const relatorio = montarRelatorio(linhas, orfas, semChave, contexto);
  const destino = path.join(RAIZ, 'reports');
  fs.mkdirSync(destino, { recursive: true });
  const arquivo = path.join(destino, `cobertura-${opcoes.camada}.md`);
  fs.writeFileSync(arquivo, relatorio, 'utf8');

  // Resumo no terminal.
  const cobertos = linhas.filter((l) => l.situacao === 'COBERTO').length;
  const faltando = linhas.filter((l) => l.situacao === 'FALTANDO');

  console.log(`\nSuíte: ${opcoes.camada}   Escopo: ${contexto.escopo}`);
  console.log(`Total na wiki (todas as fases): ${esperados.length} casos\n`);
  console.log(`  Coberto        ${cobertos}/${linhas.length}`);
  console.log(`  Faltando       ${faltando.length}`);
  console.log(`  Duplicado      ${linhas.filter((l) => l.situacao === 'DUPLICADO').length}`);
  console.log(`  Pendente       ${linhas.filter((l) => l.situacao === 'PENDENTE').length}`);
  console.log(`  Fora de escopo ${linhas.filter((l) => l.situacao === 'FORA_DE_ESCOPO').length}`);

  if (orfas.length) {
    console.log(`\n  Identificadores inexistentes na wiki: ${orfas.join(', ')}`);
  }
  console.log(`\nRelatório: ${arquivo}\n`);

  // Sem exit code de falha: a ferramenta informa, não bloqueia.
  // Identificador órfão é a única exceção — é erro de digitação, não lacuna.
  process.exit(orfas.length ? 1 : 0);
}

principal();
