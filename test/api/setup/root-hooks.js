'use strict';

/**
 * Guarda por capacidade.
 *
 * Um teste declara o que exige por tags no proprio titulo (@db, @tempo,
 * @escrita, @destrutivo). Antes de cada teste, este hook compara o exigido com
 * o que o ambiente oferece e pula o que nao pode rodar.
 *
 * Pular e diferente de passar: o teste aparece como pendente no relatorio, com
 * o motivo anexado. Uma execucao em producao que ignora metade da suite precisa
 * dizer isso em voz alta.
 *
 * Esta e a linha de defesa que importa. O `--grep` dos scripts npm e apenas
 * otimizacao — sem esta guarda, um `npm test` apontado para producao por engano
 * executaria os testes destrutivos.
 */
const { ctx } = require('./contexto');
const capacidades = require('../ambiente/capacidades');

exports.mochaHooks = {
  beforeEach() {
    const titulo = this.currentTest.fullTitle();
    const exigidas = capacidades.exigidasPeloTitulo(titulo);
    if (!exigidas.length) return;

    const faltantes = ctx().caps.faltantes(exigidas);
    if (!faltantes.length) return;

    const motivo = faltantes.map(capacidades.descrever).join(' e ');
    // Visivel no relatorio, ao lado do teste pendente.
    this.currentTest.motivoDoSkip = `ambiente "${ctx().modo}" nao permite ${motivo}`;
    this.skip();
  },
};
