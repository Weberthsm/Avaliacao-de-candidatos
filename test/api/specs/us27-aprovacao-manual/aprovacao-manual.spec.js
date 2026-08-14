'use strict';

/**
 * US-27 — Definição manual de aprovação
 *
 * Casos de Camada `API` e `Ambas`. O TC07 (origem da decisão na tela) é de
 * Camada `Web`.
 *
 * Atenção ao corpo: a wiki documenta `{"aprovado": true, "justificativa": "..."}`,
 * mas o DTO aceita apenas `aprovado` — não há campo de justificativa no modelo.
 * Enviar `justificativa` resulta em 400 por `forbidNonWhitelisted`.
 * Ver ACHADOS.md.
 *
 * Referência: wiki, US27-Aprovacao-Manual.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliador,
  montarProvaCorrigida,
  verCorrecao,
  corrigirAberta,
} = require('../../support/factories');
const { expect403 } = require('../../support/asserts');

/** Prova de peso total 100 — 40 na fechada, 60 na aberta. */
function provaDeCemPontos(notaMinima, modoAprovacao) {
  return {
    perguntas: [
      { tipo: 'FECHADA', peso: 40 },
      { tipo: 'ABERTA', peso: 60 },
    ],
    processo: { notaMinima, modoAprovacao },
    acertar: true,
  };
}

describe('US-27 — Definição manual de aprovação', function () {
  // ==========================================================================
  descrever('PATCH /attempts/:id/approve — decisão do avaliador @escrita', function () {
    it('[US-27/TC01] Aprovar manualmente um candidato | Positivo | CT01', async function () {
      // RN-27.1 — o avaliador marca o candidato como aprovado.
      const cenario = await montarProvaCorrigida({
        ...provaDeCemPontos(70, 'MANUAL'),
        pontosPorAberta: 30, // 70% — mas no modo manual nada foi decidido
      });

      const decisao = await como(cenario.avaliador).patch(
        `/attempts/${cenario.tentativa.id}/approve`,
        { aprovado: true }
      );

      expect(decisao.status, `corpo: ${JSON.stringify(decisao.body)}`).to.equal(200);
      expect(decisao.body).to.have.property('mensagem', 'Candidato aprovado');

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(resultado.body.aprovado).to.equal(true);
    });

    it('[US-27/TC02] Reprovar manualmente um candidato | Positivo | CT01', async function () {
      const cenario = await montarProvaCorrigida({
        ...provaDeCemPontos(70, 'MANUAL'),
        pontosPorAberta: 55, // 95% — desempenho alto, reprovado mesmo assim
      });

      const decisao = await como(cenario.avaliador).patch(
        `/attempts/${cenario.tentativa.id}/approve`,
        { aprovado: false }
      );

      expect(decisao.status).to.equal(200);
      expect(decisao.body).to.have.property('mensagem', 'Candidato reprovado');

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(resultado.body.scoreTotal).to.equal(95);
      expect(resultado.body.aprovado, 'a decisão do avaliador vale sobre a nota')
        .to.equal(false);
    });

    it('[US-27/TC04] Decisão manual registrada e visível no resultado | Positivo | CT03', async function () {
      // RN-27.3 — a decisão fica registrada e consultável.
      const cenario = await montarProvaCorrigida({
        ...provaDeCemPontos(70, 'MANUAL'),
        pontosPorAberta: 20,
      });

      await como(cenario.avaliador).patch(`/attempts/${cenario.tentativa.id}/approve`, {
        aprovado: true,
      });

      // Visível para o candidato...
      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(resultado.body.aprovado).to.equal(true);

      const minhas = await como(cenario.candidato).get('/attempts/my');
      const avaliacao = minhas.body.find((a) => a.id === cenario.tentativa.id);
      expect(avaliacao.aprovado).to.equal(true);
      expect(avaliacao.situacao, 'a situação acompanha a decisão').to.equal('Aprovado');

      // ...e para o avaliador, no painel e na visão de correção.
      const painel = await como(cenario.avaliador).get(
        `/processes/${cenario.processo.id}/candidates/panel`
      );
      const linha = painel.body.find((c) => c.candidatoId === cenario.candidato.id);
      expect(linha.aprovado).to.equal(true);

      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      expect(correcao.aprovado).to.equal(true);
    });
  });

  // ==========================================================================
  descrever('Prevalência sobre a decisão automática (RN-27.2) @escrita', function () {
    it('[US-27/TC03] Decisão manual prevalece sobre a automática | Borda | CT02', async function () {
      // RN-27.2. O cenário decisivo é o da ordem inversa: o avaliador decide, e
      // DEPOIS acontece uma nova correção. O recálculo não pode desfazer a
      // decisão manual.
      const cenario = await montarProvaCorrigida({
        ...provaDeCemPontos(70, 'AMBOS'),
        pontosPorAberta: 20, // 60% — reprovado automaticamente
      });

      const automatico = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(automatico.body.aprovado, 'a definição automática reprovou').to.equal(false);

      // O avaliador decide o contrário.
      await como(cenario.avaliador).patch(`/attempts/${cenario.tentativa.id}/approve`, {
        aprovado: true,
      });

      const aposDecisao = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(aposDecisao.body.aprovado).to.equal(true);

      // Uma revisão de nota dispara o recálculo — que não pode sobrescrever a
      // decisão do avaliador.
      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const aberta = correcao.respostas.find((r) => r.tipo === 'ABERTA');
      await corrigirAberta(cenario.avaliador, aberta.respostaId, 10); // 50% — pior ainda

      const aposRecalculo = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(aposRecalculo.body.scoreTotal, 'a pontuação é atualizada').to.equal(50);
      expect(
        aposRecalculo.body.aprovado,
        'a decisão manual precisa sobreviver ao recálculo automático'
      ).to.equal(true);
    });

    it('[US-27/TC05] Decisão manual em processo configurado como automático | Borda | CT04', async function () {
      // CT04 — "Ação permitida apenas nos modos que a preveem".
      //
      // O modo AUTOMATICO não prevê decisão manual, então pela leitura literal
      // do critério a ação deveria ser recusada. A aplicação aceita em qualquer
      // modo, apoiada na ADR-010 ("a decisão manual sempre prevalece").
      //
      // Os dois documentos se contradizem. A asserção segue o critério de
      // aceitação e por isso FALHA — ver ACHADOS.md.
      const cenario = await montarProvaCorrigida({
        ...provaDeCemPontos(70, 'AUTOMATICO'),
        pontosPorAberta: 20, // 60% — reprovado automaticamente
      });

      const automatico = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(automatico.body.aprovado).to.equal(false);

      const decisao = await como(cenario.avaliador).patch(
        `/attempts/${cenario.tentativa.id}/approve`,
        { aprovado: true }
      );

      expect(
        decisao.status,
        'em processo configurado como automático, a decisão manual não é prevista pelo CT04'
      ).to.not.equal(200);
    });
  });

  // ==========================================================================
  descrever('Restrição ao avaliador responsável (CT05) @escrita', function () {
    it('[US-27/TC06] Outro avaliador tenta decidir a aprovação | Permissão | CT05', async function () {
      const cenario = await montarProvaCorrigida({
        ...provaDeCemPontos(70, 'MANUAL'),
        pontosPorAberta: 30,
      });
      const intruso = await novoAvaliador();

      const decisao = await como(intruso).patch(
        `/attempts/${cenario.tentativa.id}/approve`,
        { aprovado: true }
      );

      expect403(decisao, 'posse', /Esta tentativa pertence a outro avaliador/);

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(resultado.body.aprovado, 'nenhuma decisão pode ter sido registrada')
        .to.equal(null);
    });
  });
});
