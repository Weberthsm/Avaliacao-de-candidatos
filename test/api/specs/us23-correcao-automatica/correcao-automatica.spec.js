'use strict';

/**
 * US-23 — Correção automática das questões fechadas
 *
 * Todos os casos são de Camada `API` ou `Ambas` — esta User Story não tem casos
 * de interface.
 *
 * Referência: wiki, US23-Correcao-Automatica.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  montarProvaEmAndamento,
  montarProvaEnviada,
  salvarResposta,
  enviarTentativa,
  verCorrecao,
  corrigirAberta,
} = require('../../support/factories');
const { expectShape } = require('../../support/asserts');

/** Pontuação de cada questão no resultado, indexada por perguntaId. */
async function pontosPorQuestao(candidato, tentativaId) {
  const resultado = await como(candidato).get(`/attempts/${tentativaId}/result`);
  expect(resultado.status).to.equal(200);
  return {
    corpo: resultado.body,
    porPergunta: Object.fromEntries(
      resultado.body.questoes.map((q) => [q.perguntaId, q])
    ),
  };
}

describe('US-23 — Correção automática das questões fechadas', function () {
  // ==========================================================================
  descrever('Correção no envio (RN-23.1, RN-23.2) @escrita', function () {
    it('[US-23/TC01] Acerto em questão fechada recebe o peso total | Positivo | CT01, CT02', async function () {
      const cenario = await montarProvaEnviada({
        perguntas: [{ tipo: 'FECHADA', peso: 10 }],
        acertar: true,
      });

      const { porPergunta } = await pontosPorQuestao(
        cenario.candidato,
        cenario.tentativa.id
      );
      const questao = porPergunta[cenario.perguntas[0].id];

      expect(questao.pontosObtidos, 'acerto vale o peso integral da questão').to.equal(10);
    });

    it('[US-23/TC02] Erro em questão fechada recebe zero | Negativo | CT01, CT03', async function () {
      // RN-23.2 — erro é zero, sem pontuação parcial.
      const cenario = await montarProvaEnviada({
        perguntas: [{ tipo: 'FECHADA', peso: 10 }],
        acertar: false,
      });

      const { corpo, porPergunta } = await pontosPorQuestao(
        cenario.candidato,
        cenario.tentativa.id
      );
      const questao = porPergunta[cenario.perguntas[0].id];

      expect(questao.pontosObtidos, 'erro não recebe pontuação parcial').to.equal(0);
      expect(corpo.scoreTotal, 'sem abertas, o total já está consolidado').to.equal(0);
    });

    it('[US-23/TC03] Questão fechada não respondida recebe zero | Borda | CT04', async function () {
      // CT04 — a questão intocada precisa ser pontuada com zero, sem erro de
      // processamento. É um caminho distinto do erro: não existe alternativa
      // escolhida para comparar com o gabarito.
      const cenario = await montarProvaEmAndamento({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'FECHADA', peso: 10 },
        ],
      });

      // Responde apenas a primeira; a segunda fica em branco.
      const detalhe = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      const primeira = detalhe.body.questoes[0];
      await salvarResposta(cenario.candidato, {
        tentativaId: cenario.tentativa.id,
        perguntaId: primeira.perguntaId,
        alternativaId: primeira.alternativas[0].id,
      });

      const envio = await enviarTentativa(cenario.candidato, cenario.tentativa.id);
      expect(envio.status, 'sem abertas, a avaliação já sai corrigida').to.equal('CORRIGIDA');

      const { corpo, porPergunta } = await pontosPorQuestao(
        cenario.candidato,
        cenario.tentativa.id
      );

      const respondida = porPergunta[cenario.perguntas[0].id];
      const emBranco = porPergunta[cenario.perguntas[1].id];

      expect(respondida.pontosObtidos).to.equal(10);
      expect(emBranco, 'a questão em branco precisa aparecer no resultado').to.exist;
      expect(emBranco.pontosObtidos, 'questão não respondida vale zero').to.equal(0);
      expect(emBranco.alternativaEscolhida).to.equal(null);
      expect(corpo.scoreTotal).to.equal(10);
    });

    it('[US-23/TC04] Pontuação das fechadas disponível após o envio | Positivo | CT05', async function () {
      // RN-23.3 — não é preciso esperar a correção das abertas.
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'FECHADA', peso: 5 },
          { tipo: 'ABERTA', peso: 10 },
        ],
        acertar: true,
      });

      const { corpo } = await pontosPorQuestao(cenario.candidato, cenario.tentativa.id);

      expectShape(corpo, { scoreParcial: 'number', scoreTotal: 'null|number' });
      expect(corpo.scoreParcial, 'as duas fechadas corretas já somam').to.equal(15);
      expect(
        corpo.scoreTotal,
        'o total continua indefinido enquanto houver aberta pendente'
      ).to.equal(null);
    });
  });

  // ==========================================================================
  descrever('Reprocessamento (CT06) @escrita', function () {
    it('[US-23/TC05] Reprocessamento não duplica a pontuação | Borda | CT06', async function () {
      // CT06 — a correção automática roda uma única vez por avaliação enviada.
      //
      // Um segundo envio é recusado (US-19/TC05), então o reprocessamento
      // alcançável é o recálculo disparado a cada correção de questão aberta.
      // O que se verifica é que ele RECALCULA, e não acumula.
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
        ],
        acertar: true,
      });

      const antes = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(antes.body.scoreParcial).to.equal(10);

      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const aberta = correcao.respostas.find((r) => r.tipo === 'ABERTA');

      // Três correções sucessivas da mesma questão aberta.
      await corrigirAberta(cenario.avaliador, aberta.respostaId, 5);
      await corrigirAberta(cenario.avaliador, aberta.respostaId, 7);
      await corrigirAberta(cenario.avaliador, aberta.respostaId, 8);

      const depois = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(
        depois.body.scoreParcial,
        'a pontuação das fechadas não pode ser somada de novo a cada recálculo'
      ).to.equal(10);
      expect(
        depois.body.scoreTotal,
        'o total reflete a última correção (10 da fechada + 8 da aberta)'
      ).to.equal(18);
    });
  });
});
