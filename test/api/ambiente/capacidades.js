'use strict';

/**
 * Capacidades do ambiente.
 *
 * O spec nunca pergunta em qual ambiente esta rodando — pergunta o que pode
 * fazer. Ambiente e detalhe de infraestrutura; capacidade e o que muda o teste.
 *
 * Um spec declara o que exige por tags no titulo (@db, @tempo, @escrita,
 * @destrutivo) e a guarda em setup/root-hooks.js o pula quando falta capacidade.
 */

/** @typedef {'escrita'|'banco'|'tempo'|'destrutivo'} Capacidade */

const MATRIZ = {
  // A suite cria o proprio database descartavel e sobe a propria API.
  database: { escrita: true, banco: true, tempo: true, destrutivo: true },
  // Idem, com o PostgreSQL em container.
  container: { escrita: true, banco: true, tempo: true, destrutivo: true },
  // API de terceiros: da para criar massa, mas nao ha banco nem controle de processo.
  remote: { escrita: true, banco: false, tempo: false, destrutivo: false },
  // Producao: nem escrita.
  'remote-leitura': { escrita: false, banco: false, tempo: false, destrutivo: false },
};

/** Tag no titulo do teste -> capacidade exigida. */
const POR_TAG = {
  '@escrita': 'escrita',
  '@db': 'banco',
  '@tempo': 'tempo',
  '@destrutivo': 'destrutivo',
};

const DESCRICAO = {
  escrita: 'criar dados no ambiente',
  banco: 'acesso direto ao banco de dados',
  tempo: 'subir uma instancia da API com configuracao propria',
  destrutivo: 'alterar dados alheios ao teste',
};

function criar(modo, somenteLeitura = false) {
  const chave = modo === 'remote' && somenteLeitura ? 'remote-leitura' : modo;
  const mapa = MATRIZ[chave];
  if (!mapa) throw new Error(`Modo sem capacidades declaradas: ${modo}`);

  return {
    modo: chave,
    possui: (capacidade) => Boolean(mapa[capacidade]),
    /** Capacidades exigidas que este ambiente nao tem. */
    faltantes: (exigidas) => exigidas.filter((c) => !mapa[c]),
  };
}

/** Extrai as capacidades exigidas pelas tags presentes no titulo do teste. */
function exigidasPeloTitulo(titulo) {
  const tags = String(titulo).match(/@[a-zA-Z]+/g) || [];
  const capacidades = tags.map((t) => POR_TAG[t.toLowerCase()]).filter(Boolean);
  return [...new Set(capacidades)];
}

function descrever(capacidade) {
  return DESCRICAO[capacidade] || capacidade;
}

module.exports = { criar, exigidasPeloTitulo, descrever, POR_TAG };
