'use strict';

/**
 * US-30 — Visualizar detalhes da avaliação corrigida
 *
 * Casos de Camada `API` e `Ambas`. O TC08 (exibição na interface) é de Camada `Web`.
 *
 * Referência: wiki, US30-Detalhes-Avaliacao.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliado,
  montarProvaEnviada,
  montarProvaCorrigida,
  verCorrecao,
  corrigirAberta,
} = require('../../support/factories');
const { expect403, expectShape } = require('../../support/asserts');

describe('US-30 — Visualizar detalhes da avaliação corrigida', function () {
  // ==========================================================================
  descrever('GET /attempts/:id/result — detalhamento por questão @escrita', function () {
    it('[US-30/TC01] Ver resposta, pontuação e observação por questão | Positivo | CT01', async function () {
      // RN-30.1 — resposta dada, pontos e observação, questão a questão.
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
        ],
        acertar: true,
      });

      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const aberta = correcao.respostas.find((r) => r.tipo === 'ABERTA');
      const observacao = 'Argumentação clara, faltou um exemplo prático.';
      await corrigirAberta(cenario.avaliador, aberta.respostaId, 7, observacao);

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.status).to.equal(200);
      expect(resultado.body.questoes).to.have.lengthOf(2);

      const questaoAberta = resultado.body.questoes.find((q) => q.tipo === 'ABERTA');
      expectShape(questaoAberta, {
        perguntaId: 'string',
        enunciado: 'string',
        tipo: 'string',
        peso: 'number',
        respostaTexto: 'string',
        pontosObtidos: 'number',
        observacao: 'string',
      });
      expect(questaoAberta.pontosObtidos).to.equal(7);
      expect(questaoAberta.observacao).to.equal(observacao);
      expect(questaoAberta.respostaTexto, 'a resposta dada é devolvida').to.be.a('string');

      const questaoFechada = resultado.body.questoes.find((q) => q.tipo === 'FECHADA');
      expect(questaoFechada.pontosObtidos).to.equal(10);
      expect(questaoFechada.alternativaEscolhida, 'a alternativa marcada é devolvida')
        .to.be.a('string');
    });

    it('[US-30/TC02] Questão sem observação registrada | Borda | CT02', async function () {
      // CT02 — a ausência de observação não pode quebrar a consulta.
      const cenario = await montarProvaCorrigida({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
        ],
        acertar: true,
        pontosPorAberta: 6, // corrigida sem observação
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.status, 'a consulta funciona normalmente').to.equal(200);
      resultado.body.questoes.forEach((q) => {
        expect(q, 'o campo existe mesmo vazio').to.have.property('observacao');
        expect(q.observacao, 'sem observação vira null').to.equal(null);
      });
      expect(resultado.body.questoes.find((q) => q.tipo === 'ABERTA').pontosObtidos)
        .to.equal(6);
    });
  });

  // ==========================================================================
  descrever('Exibição do gabarito (RN-30.2) @escrita', function () {
    it('[US-30/TC03] Gabarito exibido quando o processo permite | Positivo | CT03', async function () {
      const cenario = await montarProvaCorrigida({
        perguntas: [{ tipo: 'FECHADA', peso: 10 }],
        processo: { exibirGabarito: true },
        acertar: true,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      const fechada = resultado.body.questoes.find((q) => q.tipo === 'FECHADA');
      expect(fechada, 'a questão fechada aparece no resultado').to.exist;
      expect(
        fechada.alternativaCorreta,
        'com o processo configurado, o gabarito é devolvido'
      ).to.be.a('string');
      // O candidato acertou, então a escolhida é a correta.
      expect(fechada.alternativaCorreta).to.equal(fechada.alternativaEscolhida);
    });

    it('[US-30/TC04] Gabarito oculto quando o processo não permite | Negativo | CT04', async function () {
      // RN-30.2 — sem a configuração, a alternativa correta não pode ser
      // deduzida da resposta.
      const cenario = await montarProvaCorrigida({
        perguntas: [{ tipo: 'FECHADA', peso: 10 }],
        processo: { exibirGabarito: false },
        acertar: false, // erra, para que o gabarito não coincida com a escolha
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      const fechada = resultado.body.questoes.find((q) => q.tipo === 'FECHADA');
      // O campo é omitido do JSON, não devolvido como null: a aplicação atribui
      // `undefined`, e a serialização remove a chave.
      expect(
        fechada,
        'o gabarito não pode aparecer quando o processo não o autoriza'
      ).to.not.have.property('alternativaCorreta');
      expect(fechada.alternativaEscolhida, 'a escolha do candidato continua visível')
        .to.be.a('string');
      expect(fechada.pontosObtidos, 'e a pontuação também').to.equal(0);
    });
  });

  // ==========================================================================
  descrever('Feedback e acesso (RN-30.3, CT06, CT07) @escrita', function () {
    it('[US-30/TC05] Feedback geral exibido após a correção completa | Positivo | CT05', async function () {
      // RN-30.3 — o feedback aparece nesta área, depois da correção completa.
      const feedback = 'Desempenho consistente; atenção aos conceitos de cobertura.';
      const cenario = await montarProvaCorrigida({
        perguntas: [{ tipo: 'FECHADA', peso: 10 }, { tipo: 'ABERTA', peso: 10 }],
        acertar: true,
        pontosPorAberta: 9,
      });

      await como(cenario.avaliador).patch(`/attempts/${cenario.tentativa.id}/feedback`, {
        feedbackGeral: feedback,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.body.status).to.equal('CORRIGIDA');
      expect(resultado.body.feedbackGeral).to.equal(feedback);
    });

    it('[US-30/TC06] Detalhes indisponíveis antes da correção completa | Negativo | CT06', async function () {
      // CT06 — "consulta bloqueada OU restrita ao resultado parcial". A
      // aplicação escolheu a segunda forma: a consulta responde, mas sem o que
      // ainda não existe.
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
        ],
        processo: { exibirGabarito: true },
        acertar: true,
      });

      await como(cenario.avaliador).patch(`/attempts/${cenario.tentativa.id}/feedback`, {
        feedbackGeral: 'Feedback escrito antes de terminar a correção.',
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.status, 'a consulta em si é permitida').to.equal(200);
      expect(resultado.body.status).to.equal('ENVIADA');
      expect(resultado.body.scoreTotal, 'sem resultado final').to.equal(null);
      expect(resultado.body.feedbackGeral, 'sem feedback').to.equal(null);

      const aberta = resultado.body.questoes.find((q) => q.tipo === 'ABERTA');
      expect(aberta.pontosObtidos, 'a aberta ainda não tem nota').to.equal(null);
      expect(aberta.observacao, 'nem observação').to.equal(null);

      const fechada = resultado.body.questoes.find((q) => q.tipo === 'FECHADA');
      expect(
        fechada,
        'mesmo com exibirGabarito ligado, o gabarito não sai antes da correção completa'
      ).to.not.have.property('alternativaCorreta');
    });

    it('[US-30/TC07] Acessar os detalhes da avaliação de outro candidato | Permissão | CT07', async function () {
      // CT07 — a consulta é restrita ao próprio candidato.
      const cenario = await montarProvaCorrigida({ perguntas: ['ABERTA'] });
      const estranho = await novoAvaliado();

      const consulta = await como(estranho).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect403(consulta, 'posse', /Esta avaliação pertence a outro candidato/);
    });
  });
});
