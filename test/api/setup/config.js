'use strict';

/**
 * Carrega e valida a configuracao da suite.
 *
 * Precedencia (o ultimo vence):
 *   env/.env.<TEST_ENV>  ->  env/.env.<TEST_ENV>.local  ->  variaveis ja no processo
 *
 * As variaveis ja presentes no processo vencem sempre para que o CI possa
 * sobrescrever qualquer valor sem editar arquivo.
 *
 * A validacao falha CEDO e com instrucao acionavel: um erro de configuracao aqui
 * custa segundos; o mesmo erro descoberto no meio do provisionamento vira um
 * timeout opaco.
 */
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const MODOS = ['auto', 'database', 'container', 'remote'];

class ErroDeConfiguracao extends Error {
  constructor(mensagem) {
    super(mensagem);
    this.name = 'ErroDeConfiguracao';
  }
}

function lerArquivo(caminho) {
  if (!fs.existsSync(caminho)) return null;
  return dotenv.parse(fs.readFileSync(caminho));
}

function comoBooleano(valor, padrao = false) {
  if (valor === undefined || valor === '') return padrao;
  return ['1', 'true', 'sim', 'yes'].includes(String(valor).toLowerCase());
}

function comoInteiro(valor, padrao) {
  const n = Number.parseInt(valor, 10);
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

let cache = null;

function carregar() {
  if (cache) return cache;

  const ambiente = process.env.TEST_ENV || 'dev';
  const dirEnv = path.resolve(__dirname, '..', 'env');
  const arquivoBase = path.join(dirEnv, `.env.${ambiente}`);
  const arquivoLocal = `${arquivoBase}.local`;

  const base = lerArquivo(arquivoBase);
  if (!base) {
    throw new ErroDeConfiguracao(
      `Arquivo de ambiente nao encontrado: ${arquivoBase}\n` +
        `Copie env/.env.example para env/.env.${ambiente} e preencha os valores.\n` +
        `Ambiente selecionado por TEST_ENV (atual: "${ambiente}").`
    );
  }

  const combinado = { ...base, ...(lerArquivo(arquivoLocal) || {}) };

  // Variavel ja definida no processo vence o arquivo (permite override em CI).
  for (const [chave, valor] of Object.entries(combinado)) {
    if (process.env[chave] === undefined || process.env[chave] === '') {
      process.env[chave] = valor;
    }
  }

  const modo = (process.env.MODO || 'auto').toLowerCase();
  if (!MODOS.includes(modo)) {
    throw new ErroDeConfiguracao(
      `MODO invalido: "${modo}". Valores aceitos: ${MODOS.join(', ')}.`
    );
  }

  const cfg = {
    ambiente,
    modo,
    arquivoBase,
    apiDir: process.env.API_DIR
      ? path.resolve(__dirname, '..', process.env.API_DIR)
      : null,
    dbAdminUrl: process.env.DB_ADMIN_URL || null,
    dbPrefixo: process.env.DB_PREFIXO || 'avaliacao_test',
    imagemPostgres: process.env.IMAGEM_POSTGRES || 'postgres:16-alpine',
    baseUrl: (process.env.BASE_URL || '').replace(/\/+$/, '') || null,
    somenteLeitura: comoBooleano(process.env.SOMENTE_LEITURA, false),
    adminEmail: process.env.ADMIN_EMAIL || null,
    adminSenha: process.env.ADMIN_PASSWORD || null,
    timeoutHttpMs: comoInteiro(process.env.TIMEOUT_HTTP_MS, 15000),
  };

  validar(cfg);
  cache = cfg;
  return cfg;
}

function validar(cfg) {
  const faltando = [];
  if (!cfg.adminEmail) faltando.push('ADMIN_EMAIL');
  if (!cfg.adminSenha) faltando.push('ADMIN_PASSWORD');

  if (faltando.length) {
    const sugestao =
      cfg.modo === 'remote'
        ? `\nEm ambientes remotos as credenciais ficam em ${cfg.arquivoBase}.local (ignorado pelo git).`
        : '';
    throw new ErroDeConfiguracao(
      `Configuracao incompleta em ${cfg.arquivoBase}: ${faltando.join(', ')}.${sugestao}`
    );
  }

  if (cfg.modo === 'remote') {
    if (!cfg.baseUrl) {
      throw new ErroDeConfiguracao(
        `MODO=remote exige BASE_URL preenchida em ${cfg.arquivoBase}.`
      );
    }
    return;
  }

  // Modos gerenciados: a suite sobe a propria API.
  if (!cfg.apiDir) {
    throw new ErroDeConfiguracao(
      `MODO=${cfg.modo} exige API_DIR apontando para a pasta da aplicacao.`
    );
  }
  if (!fs.existsSync(cfg.apiDir)) {
    throw new ErroDeConfiguracao(`API_DIR nao existe: ${cfg.apiDir}`);
  }
  if (!fs.existsSync(path.join(cfg.apiDir, 'dist', 'main.js'))) {
    throw new ErroDeConfiguracao(
      `Build da aplicacao ausente: ${path.join(cfg.apiDir, 'dist', 'main.js')}\n` +
        `Gere com:  cd ${cfg.apiDir} && npm run build`
    );
  }
  if (cfg.modo !== 'container' && !cfg.dbAdminUrl) {
    throw new ErroDeConfiguracao(
      `MODO=${cfg.modo} exige DB_ADMIN_URL — conexao com um banco onde a suite ` +
        `possa criar e apagar databases.`
    );
  }
}

module.exports = { carregar, ErroDeConfiguracao };
