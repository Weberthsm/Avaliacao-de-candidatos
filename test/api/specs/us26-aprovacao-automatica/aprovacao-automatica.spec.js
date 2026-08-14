'use strict';

/**
 * US-26 — Definição automática de aprovação
 *
 * Casos de Camada `API` e `Ambas`. O TC06 (situação exibida na tela) é de
 * Camada `Web`.
 *
 * Os cenários usam pesos que somam 100 de propósito: assim a pontuação obtida é
 * numericamente igual ao percentual de desempenho, e a comparação com a nota
 * mínima fica direta de ler.
 *
 * Referência: wiki, US26-Aprovacao-Automatica.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  montarProvaEnviada,
  montarProvaCorrigida,
  verCorrecao,
  corrigirAberta,
} = require('../../support/factories');

/**
 * Prova com peso total 100 — 40 em uma fechada e 60 em uma aberta.
 * O desempenho final é definido pelos pontos dados à aberta.
 */
function provaDeCemPontos(notaMinima, modoAprovacao = 'AUTOMATICO') {
  return {
    perguntas: [
      { tipo: 'FECHADA', peso: 40 },
      { tipo: 'ABERTA', peso: 60 },
    ],
    processo: { notaMinima, modoAprovacao },
    acertar: true,
  };
}

describe('US-26 — Definição automática de aprovação', function () {
  // ==========================================================================
  descrever('Aprovação pela nota mínima (RN-26.2) @escrita', function () {
    it('[US-26/TC01] Aprovação automática ao superar a nota mínima | Positivo | CT03', async function () {
      // 40 da fechada + 40 da aberta = 80% de desempenho, nota mínima 70.
      const cenario = await montarProvaCorrigida({
        ...provaDeCemPontos(70),
        pontosPorAberta: 40,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.body.scoreTotal).to.equal(80);
      expect(resultado.body.aprovado, '80% supera a nota mínima de 70').to.equal(true);
      expect(resultado.body.status).to.equal('CORRIGIDA');
    });

    it('[US-26/TC02] Reprovação automática abaixo da nota mínima | Negativo | CT04', async function () {
      // 40 da fechada + 20 da aberta = 60% de desempenho, nota mínima 70.
      const cenario = await montarProvaCorrigida({
        ...provaDeCemPontos(70),
        pontosPorAberta: 20,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.body.scoreTotal).to.equal(60);
      expect(resultado.body.aprovado, '60% fica abaixo da nota mínima de 70')
        .to.equal(false);
    });

    it('[US-26/TC03] Desempenho exatamente igual à nota mínima | Borda | CT05', async function () {
      // RN-26.2 — "igual ou superior" aprova. 40 + 30 = 70%, nota mínima 70.
      const cenario = await montarProvaCorrigida({
        ...provaDeCemPontos(70),
        pontosPorAberta: 30,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.body.scoreTotal).to.equal(70);
      expect(
        resultado.body.aprovado,
        'desempenho igual à nota mínima precisa aprovar'
      ).to.equal(true);
    });
  });

  // ==========================================================================
  descrever('Condições da definição automática (RN-26.1, RN-26.3) @escrita', function () {
    it('[US-26/TC04] Definição automática aguarda a correção das abertas | Borda | CT02', async function () {
      // RN-26.1 — nada é decidido enquanto houver aberta pendente, mesmo que a
      // pontuação já acumulada seja suficiente para aprovar.
      const cenario = await montarProvaEnviada({
        ...provaDeCemPontos(30),
      });

      const antes = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(antes.body.scoreParcial, 'a fechada já vale 40').to.equal(40);
      expect(
        antes.body.aprovado,
        'apesar de 40 já superar a nota mínima de 30, a decisão aguarda a correção'
      ).to.equal(null);
      expect(antes.body.status).to.equal('ENVIADA');

      // Corrigida a aberta, a decisão sai.
      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const aberta = correcao.respostas.find((r) => r.tipo === 'ABERTA');
      await corrigirAberta(cenario.avaliador, aberta.respostaId, 10);

      const depois = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(depois.body.status).to.equal('CORRIGIDA');
      expect(depois.body.aprovado, '50% supera a nota mínima de 30').to.equal(true);
    });

    it('[US-26/TC05] Processo em modo manual não recebe definição automática | Borda | CT01', async function () {
      // RN-26.3 — no modo manual, a decisão é do avaliador, e a correção
      // completa não pode decidir sozinha.
      const cenario = await montarProvaCorrigida({
        ...provaDeCemPontos(70, 'MANUAL'),
        pontosPorAberta: 50, // 90% — aprovaria com folga no modo automático
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.body.scoreTotal, 'a pontuação é apurada normalmente').to.equal(90);
      expect(resultado.body.status).to.equal('CORRIGIDA');
      expect(
        resultado.body.aprovado,
        'no modo manual, nenhuma decisão automática pode ser tomada'
      ).to.equal(null);

      // No modo AMBOS, a definição automática volta a valer.
      const comAmbos = await montarProvaCorrigida({
        ...provaDeCemPontos(70, 'AMBOS'),
        pontosPorAberta: 50,
      });
      const resultadoAmbos = await como(comAmbos.candidato).get(
        `/attempts/${comAmbos.tentativa.id}/result`
      );
      expect(
        resultadoAmbos.body.aprovado,
        'o modo AMBOS prevê a definição automática'
      ).to.equal(true);
    });
  });
});
