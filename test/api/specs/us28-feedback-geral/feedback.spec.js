'use strict';

/**
 * US-28 — Registrar feedback geral
 *
 * Casos de Camada `API` e `Ambas`. O TC06 (áreas de escrita e leitura) é de
 * Camada `Web`.
 *
 * Referência: wiki, US28-Feedback-Geral.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliador,
  montarProvaEnviada,
  montarProvaCorrigida,
  verCorrecao,
  corrigirAberta,
} = require('../../support/factories');
const { expect403 } = require('../../support/asserts');

const FEEDBACK = 'Bom domínio conceitual; recomendo aprofundar modelagem de testes.';

describe('US-28 — Registrar feedback geral', function () {
  // ==========================================================================
  descrever('PATCH /attempts/:id/feedback — registro @escrita', function () {
    it('[US-28/TC01] Escrever feedback geral sobre o desempenho | Positivo | CT01', async function () {
      // RN-28.1 — texto livre vinculado à avaliação do candidato.
      const cenario = await montarProvaCorrigida({ perguntas: ['FECHADA', 'ABERTA'] });

      const registro = await como(cenario.avaliador).patch(
        `/attempts/${cenario.tentativa.id}/feedback`,
        { feedbackGeral: FEEDBACK }
      );

      expect(registro.status, `corpo: ${JSON.stringify(registro.body)}`).to.equal(200);
      expect(registro.body).to.have.property('mensagem', 'Feedback registrado');

      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      expect(correcao.feedbackGeral).to.equal(FEEDBACK);
    });

    it('[US-28/TC02] Alterar o feedback já registrado | Borda | CT02', async function () {
      // CT02 — o novo texto substitui o anterior.
      const cenario = await montarProvaCorrigida({ perguntas: ['ABERTA'] });

      await como(cenario.avaliador).patch(`/attempts/${cenario.tentativa.id}/feedback`, {
        feedbackGeral: 'Primeira versão do feedback.',
      });
      await como(cenario.avaliador).patch(`/attempts/${cenario.tentativa.id}/feedback`, {
        feedbackGeral: 'Versão revisada, mais detalhada.',
      });

      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      expect(correcao.feedbackGeral).to.equal('Versão revisada, mais detalhada.');

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(
        resultado.body.feedbackGeral,
        'o candidato lê apenas a versão mais recente'
      ).to.equal('Versão revisada, mais detalhada.');
    });
  });

  // ==========================================================================
  descrever('Visibilidade para o candidato (RN-28.2) @escrita', function () {
    it('[US-28/TC03] Feedback indisponível antes da correção completa | Negativo | CT03', async function () {
      // RN-28.2 — o candidato não pode ler o feedback enquanto houver questão a
      // corrigir: o texto pode mudar junto com as notas ainda não dadas.
      const cenario = await montarProvaEnviada({
        perguntas: ['FECHADA', 'ABERTA'],
      });

      // O avaliador já escreve o feedback, ainda durante a correção.
      await como(cenario.avaliador).patch(`/attempts/${cenario.tentativa.id}/feedback`, {
        feedbackGeral: FEEDBACK,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.body.status, 'ainda há aberta pendente').to.equal('ENVIADA');
      expect(
        resultado.body.feedbackGeral,
        'o feedback não pode chegar ao candidato antes da correção completa'
      ).to.equal(null);

      // Mas o avaliador enxerga o que escreveu.
      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      expect(correcao.feedbackGeral).to.equal(FEEDBACK);
    });

    it('[US-28/TC04] Feedback visível ao candidato após a correção completa | Positivo | CT04', async function () {
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
        ],
      });

      await como(cenario.avaliador).patch(`/attempts/${cenario.tentativa.id}/feedback`, {
        feedbackGeral: FEEDBACK,
      });

      const antes = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(antes.body.feedbackGeral).to.equal(null);

      // Concluída a correção, o feedback é liberado.
      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const aberta = correcao.respostas.find((r) => r.tipo === 'ABERTA');
      await corrigirAberta(cenario.avaliador, aberta.respostaId, 8);

      const depois = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(depois.body.status).to.equal('CORRIGIDA');
      expect(depois.body.feedbackGeral, 'agora o candidato lê o feedback').to.equal(FEEDBACK);
    });
  });

  // ==========================================================================
  descrever('Restrição ao avaliador responsável (CT05) @escrita', function () {
    it('[US-28/TC05] Outro avaliador tenta registrar o feedback | Permissão | CT05', async function () {
      const cenario = await montarProvaCorrigida({ perguntas: ['ABERTA'] });
      const intruso = await novoAvaliador();

      const registro = await como(intruso).patch(
        `/attempts/${cenario.tentativa.id}/feedback`,
        { feedbackGeral: 'Feedback de quem não corrigiu esta prova.' }
      );

      expect403(registro, 'posse', /Esta tentativa pertence a outro avaliador/);

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(resultado.body.feedbackGeral, 'nada pode ter sido gravado').to.equal(null);
    });
  });
});
