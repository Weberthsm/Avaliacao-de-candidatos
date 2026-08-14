'use strict';

/**
 * US-19 — Finalizar e enviar avaliação
 *
 * Casos de Camada `API` e `Ambas`. O TC02 (cancelar a finalização) é de Camada
 * `Web`: a confirmação explícita da RN-19.1 acontece na interface, e a API só
 * recebe o envio já confirmado.
 *
 * Referência: wiki, US19-Finalizar-Envio.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  montarProvaEmAndamento,
  montarProvaEnviada,
  responderTudo,
  enviarTentativa,
} = require('../../support/factories');
const { expectErroDeRegra, expectShape } = require('../../support/asserts');

describe('US-19 — Finalizar e enviar avaliação', function () {
  // ==========================================================================
  descrever('PATCH /attempts/:id/submit — envio @escrita', function () {
    it('[US-19/TC01] Finalizar avaliação com confirmação | Positivo | CT01, CT03', async function () {
      const cenario = await montarProvaEmAndamento({ perguntas: ['FECHADA', 'ABERTA'] });
      await responderTudo(cenario.candidato, cenario.tentativa.id);

      const envio = await como(cenario.candidato).patch(
        `/attempts/${cenario.tentativa.id}/submit`
      );

      expect(envio.status, `corpo: ${JSON.stringify(envio.body)}`).to.equal(200);
      expectShape(envio.body, {
        id: 'string',
        status: 'string',
        situacao: 'string',
        finalizadoEm: 'string',
      });
      // Com uma questão aberta pendente, a avaliação fica aguardando correção.
      expect(envio.body.status).to.equal('ENVIADA');
      expect(envio.body.situacao).to.equal('Aguardando correção');
    });

    it('[US-19/TC03] Horário de término registrado no envio | Positivo | CT03', async function () {
      // RN-19.2 — data e hora de término persistidas no momento do envio.
      const cenario = await montarProvaEmAndamento({ perguntas: ['ABERTA'] });
      await responderTudo(cenario.candidato, cenario.tentativa.id);

      const antes = Date.now();
      const envio = await enviarTentativa(cenario.candidato, cenario.tentativa.id);
      const depois = Date.now();

      const finalizadoEm = new Date(envio.finalizadoEm).getTime();
      expect(Number.isNaN(finalizadoEm), 'finalizadoEm precisa ser uma data válida')
        .to.equal(false);
      expect(finalizadoEm).to.be.at.least(antes - 1000);
      expect(finalizadoEm).to.be.at.most(depois + 1000);

      // O término é posterior ao início.
      const inicio = new Date(cenario.tentativa.iniciadoEm).getTime();
      expect(finalizadoEm).to.be.at.least(inicio);
    });

    it('[US-19/TC04] Alterar resposta após o envio | Negativo | CT04', async function () {
      // RN-19.3 — respostas bloqueadas depois do envio.
      const cenario = await montarProvaEnviada({ perguntas: ['ABERTA'] });

      const alteracao = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: cenario.perguntas[0].id,
        textoResposta: 'Alteração após o envio',
      });

      expectErroDeRegra(alteracao, 400, 'A avaliação já foi finalizada');
    });

    it('[US-19/TC05] Enviar avaliação que já foi enviada | Negativo | CT05', async function () {
      // CT05 — o envio não pode ser repetido.
      const cenario = await montarProvaEnviada({ perguntas: ['ABERTA'] });

      const reenvio = await como(cenario.candidato).patch(
        `/attempts/${cenario.tentativa.id}/submit`
      );

      expectErroDeRegra(reenvio, 400, 'A avaliação já foi finalizada');
    });
  });

  // ==========================================================================
  descrever('GET /attempts/:id/result — pontuação após o envio @escrita', function () {
    it('[US-19/TC06] Pontuação das fechadas disponível após o envio | Positivo | CT06', async function () {
      // RN-19.4 — a correção automática das fechadas ocorre no envio.
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
        ],
        acertar: true,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.status).to.equal(200);
      expect(
        resultado.body.scoreParcial,
        'as duas fechadas corretas somam 20 pontos assim que a prova é enviada'
      ).to.equal(20);

      // As fechadas já têm pontuação individual; a aberta ainda não.
      const fechadas = resultado.body.questoes.filter((q) => q.tipo === 'FECHADA');
      const abertas = resultado.body.questoes.filter((q) => q.tipo === 'ABERTA');
      fechadas.forEach((q) =>
        expect(q.pontosObtidos, 'fechada corrigida na hora').to.equal(10)
      );
      abertas.forEach((q) =>
        expect(q.pontosObtidos, 'aberta ainda sem pontuação').to.equal(null)
      );
    });

    it('[US-19/TC07] Questões abertas indicadas como aguardando correção | Positivo | CT07', async function () {
      // CT07 — a situação de pendência precisa ser visível ao candidato.
      const cenario = await montarProvaEnviada({
        perguntas: ['FECHADA', 'ABERTA', 'ABERTA'],
      });

      const minhas = await como(cenario.candidato).get('/attempts/my');
      const avaliacao = minhas.body.find((a) => a.id === cenario.tentativa.id);

      expect(avaliacao, 'a avaliação enviada aparece em "minhas"').to.exist;
      expect(avaliacao.situacao).to.equal('Aguardando correção');
      expect(avaliacao.abertasPendentes, 'as duas abertas estão pendentes').to.equal(2);
      expect(
        avaliacao.scoreTotal,
        'o total só existe depois de corrigir todas as abertas'
      ).to.equal(null);

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(resultado.body.status).to.equal('ENVIADA');
      expect(resultado.body.scoreTotal).to.equal(null);
      expect(
        resultado.body.scoreParcial,
        'o parcial das fechadas já está disponível'
      ).to.be.a('number');
    });
  });
});
