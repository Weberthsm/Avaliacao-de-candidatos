'use strict';

/**
 * `descrever` — variante de `describe` que checa capacidades antes do `before`
 * do bloco.
 *
 * A guarda em setup/root-hooks.js roda no `beforeEach`, ou seja, DEPOIS do
 * `before` do bloco. Para um bloco cujo `before` monta massa cara — ou
 * impossivel no ambiente atual — isso e tarde demais: a montagem explodiria
 * antes de qualquer teste ser pulado.
 *
 *   descrever('US-20 — envio automatico @escrita @db', function () {
 *     before(async () => { ... })   // nao executa em ambiente sem essas capacidades
 *   });
 *
 * As tags no titulo do bloco valem para os testes internos, porque a guarda do
 * root hook le o titulo completo (`fullTitle`), que inclui os describes pais.
 */
const { ctx } = require('../setup/contexto');
const capacidades = require('../ambiente/capacidades');

function checar(titulo) {
  const exigidas = capacidades.exigidasPeloTitulo(titulo);
  if (!exigidas.length) return null;
  const faltantes = ctx().caps.faltantes(exigidas);
  if (!faltantes.length) return null;
  return faltantes.map(capacidades.descrever).join(' e ');
}

function descrever(titulo, corpo) {
  return describe(titulo, function () {
    before(function () {
      const motivo = checar(titulo);
      if (motivo) this.skip();
    });
    corpo.call(this);
  });
}

descrever.only = function only(titulo, corpo) {
  return describe.only(titulo, function () {
    before(function () {
      if (checar(titulo)) this.skip();
    });
    corpo.call(this);
  });
};

descrever.skip = function skip(titulo, corpo) {
  return describe.skip(titulo, corpo);
};

module.exports = { descrever };
