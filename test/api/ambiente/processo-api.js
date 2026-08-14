'use strict';

/**
 * Ciclo de vida do processo da aplicacao.
 *
 * Duas regras aprendidas em ambiente Windows, e por isso explicitas aqui:
 *
 *  1. O processo longevo da API e iniciado com `node dist/main.js` e `shell:false`,
 *     NUNCA com `npm run start`. O `npm.cmd` e um wrapper: matar o wrapper deixa
 *     o node orfao segurando a porta, e a proxima execucao falha com EADDRINUSE.
 *
 *  2. Comandos curtos (prisma, seed) usam `shell:true` sem risco — a suite aguarda
 *     o termino deles, entao nao ha wrapper vivo para orfanar nada.
 */
const { spawn } = require('node:child_process');
const { createServer } = require('node:net');

const LIMITE_LOG = 200;

/** Porta livre atribuida pelo sistema operacional. */
function portaLivre() {
  return new Promise((resolve, reject) => {
    const servidor = createServer();
    servidor.on('error', reject);
    servidor.listen(0, '127.0.0.1', () => {
      const { port } = servidor.address();
      servidor.close(() => resolve(port));
    });
  });
}

/**
 * Sobe a aplicacao e devolve um handle com o buffer de log.
 * O cwd precisa ser a pasta da aplicacao: o bootstrap grava
 * `resources/swagger.{json,yaml}` relativo ao diretorio corrente.
 */
function subirApi({ apiDir, env, apelido = 'api' }) {
  const filho = spawn(process.execPath, ['dist/main.js'], {
    cwd: apiDir,
    env: { ...process.env, ...env },
    shell: false,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const linhas = [];
  const registrar = (buffer) => {
    for (const linha of buffer.toString().split(/\r?\n/)) {
      if (!linha.trim()) continue;
      linhas.push(linha);
      if (linhas.length > LIMITE_LOG) linhas.shift();
    }
  };
  filho.stdout.on('data', registrar);
  filho.stderr.on('data', registrar);

  let encerrouSozinho = null;
  filho.on('exit', (codigo, sinal) => {
    encerrouSozinho = { codigo, sinal };
  });

  return {
    apelido,
    processo: filho,
    /** Ultimas linhas do log, para compor mensagens de diagnostico. */
    log: (quantidade = 40) => linhas.slice(-quantidade).join('\n'),
    /** Preenchido se o processo morreu por conta propria. */
    saida: () => encerrouSozinho,
  };
}

/** Encerra o processo: SIGTERM, e SIGKILL se nao sair no prazo. */
async function matar(handle, prazoMs = 5000) {
  if (!handle || !handle.processo || handle.processo.exitCode !== null) return;

  const processo = handle.processo;
  const morreu = new Promise((resolve) => processo.once('exit', resolve));

  processo.kill('SIGTERM');

  const expirou = await Promise.race([
    morreu.then(() => false),
    new Promise((resolve) => setTimeout(() => resolve(true), prazoMs)),
  ]);

  if (expirou && processo.exitCode === null) {
    processo.kill('SIGKILL');
    await morreu;
  }
}

/**
 * Executa um comando curto e aguarda o termino.
 * Lanca com a saida capturada quando o codigo de saida nao e zero — sem isso,
 * uma migration quebrada vira um erro silencioso lá na frente.
 */
function executarComando(comando, argumentos, { cwd, env, descricao }) {
  return new Promise((resolve, reject) => {
    const filho = spawn(comando, argumentos, {
      cwd,
      env: { ...process.env, ...env },
      shell: true, // npx/npm sao .cmd no Windows
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let saida = '';
    filho.stdout.on('data', (b) => (saida += b.toString()));
    filho.stderr.on('data', (b) => (saida += b.toString()));

    filho.on('error', (erro) =>
      reject(new Error(`${descricao} — falha ao executar: ${erro.message}`))
    );
    filho.on('exit', (codigo) => {
      if (codigo === 0) return resolve(saida);
      reject(
        new Error(
          `${descricao} — terminou com codigo ${codigo}.\n` +
            `Comando: ${comando} ${argumentos.join(' ')}\n` +
            `Pasta: ${cwd}\n--- saida ---\n${saida.trim().slice(-2000)}`
        )
      );
    });
  });
}

module.exports = { portaLivre, subirApi, matar, executarComando };
