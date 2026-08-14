'use strict';

/**
 * US-15 — Responder questões
 *
 * Casos de Camada `API` e `Ambas`. O TC08 (campo conforme o tipo) é de Camada `Web`.
 *
 * Referência: wiki, US15-Responder-Questoes.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliado,
  montarProvaEmAndamento,
  montarProvaEnviada,
  montarProcessoPublicado,
  criarPerguntaAberta,
  iniciarTentativa,
  salvarResposta,
} = require('../../support/factories');
const { expectErroDeRegra, expect403 } = require('../../support/asserts');

const UUID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';

/** Localiza a questão de um tipo no detalhe da tentativa. */
async function questaoDoTipo(candidato, tentativaId, tipo) {
  const detalhe = await como(candidato).get(`/attempts/${tentativaId}`);
  const questao = detalhe.body.questoes.find((q) => q.tipo === tipo);
  expect(questao, `a prova precisa ter uma questão ${tipo}`).to.exist;
  return questao;
}

describe('US-15 — Responder questões', function () {
  // ==========================================================================
  descrever('PUT /answers — registro de respostas @escrita', function () {
    it('[US-15/TC01] Responder uma pergunta aberta | Positivo | CT01', async function () {
      // RN-15.1 — texto livre.
      const cenario = await montarProvaEmAndamento({ perguntas: ['ABERTA'] });
      const texto = 'Condição de teste é um aspecto testável do sistema.';

      const resposta = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: cenario.perguntas[0].id,
        textoResposta: texto,
      });

      expect(resposta.status, `corpo: ${JSON.stringify(resposta.body)}`).to.equal(200);
      expect(resposta.body).to.have.property('mensagem', 'Resposta salva');

      const detalhe = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      const questao = detalhe.body.questoes[0];
      expect(questao.respostaAtual.textoResposta).to.equal(texto);
    });

    it('[US-15/TC02] Responder uma pergunta fechada | Positivo | CT02', async function () {
      // RN-15.2 — seleção de uma única alternativa.
      const cenario = await montarProvaEmAndamento({ perguntas: ['FECHADA'] });
      const questao = await questaoDoTipo(cenario.candidato, cenario.tentativa.id, 'FECHADA');
      const escolhida = questao.alternativas[1];

      const resposta = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: questao.perguntaId,
        alternativaId: escolhida.id,
      });

      expect(resposta.status).to.equal(200);

      const detalhe = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      const atualizada = detalhe.body.questoes[0];
      expect(atualizada.respostaAtual.alternativaId).to.equal(escolhida.id);
      expect(
        atualizada.respostaAtual.textoResposta,
        'pergunta fechada não guarda texto'
      ).to.equal(null);
    });
  });

  // ==========================================================================
  descrever('PUT /answers — validação por tipo (CT03) @escrita', function () {
    it('[US-15/TC03] Responder fechada com alternativa inexistente | Negativo | CT03', async function () {
      const cenario = await montarProvaEmAndamento({ perguntas: ['FECHADA'] });
      const questao = await questaoDoTipo(cenario.candidato, cenario.tentativa.id, 'FECHADA');

      const resposta = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: questao.perguntaId,
        alternativaId: UUID_INEXISTENTE,
      });

      expectErroDeRegra(resposta, 400, 'Alternativa inválida para esta pergunta');
    });

    it('[US-15/TC04] Enviar texto livre para uma pergunta fechada | Negativo | CT03', async function () {
      // A resposta precisa ser compatível com o tipo da pergunta.
      const cenario = await montarProvaEmAndamento({ perguntas: ['FECHADA'] });
      const questao = await questaoDoTipo(cenario.candidato, cenario.tentativa.id, 'FECHADA');

      const resposta = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: questao.perguntaId,
        textoResposta: 'Texto onde deveria haver uma alternativa selecionada',
      });

      expectErroDeRegra(resposta, 400, 'Selecione uma alternativa');
    });

    it('[US-15/TC06] Responder pergunta que não pertence à avaliação | Negativo | CT05', async function () {
      const cenario = await montarProvaEmAndamento({ perguntas: ['ABERTA'] });
      // Pergunta do mesmo avaliador, mas fora deste processo.
      const forasteira = await criarPerguntaAberta(cenario.avaliador);

      const resposta = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: forasteira.id,
        textoResposta: 'Resposta para uma pergunta que não está na prova',
      });

      expectErroDeRegra(resposta, 400, 'Pergunta não pertence a este processo');
    });
  });

  // ==========================================================================
  descrever('PUT /answers — estado e posse (CT04, CT06) @escrita', function () {
    it('[US-15/TC05] Responder após o envio da avaliação | Negativo | CT04', async function () {
      // RN-15.3 — só enquanto a avaliação está em andamento.
      const cenario = await montarProvaEnviada({ perguntas: ['ABERTA'] });

      const resposta = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: cenario.perguntas[0].id,
        textoResposta: 'Tentativa de alteração depois do envio',
      });

      expectErroDeRegra(resposta, 400, 'A avaliação já foi finalizada');
    });

    it('[US-15/TC07] Responder a avaliação de outro candidato | Permissão | CT06', async function () {
      // CT06 — só o dono da avaliação registra respostas nela.
      const cenario = await montarProvaEmAndamento({ perguntas: ['ABERTA'] });
      const intruso = await novoAvaliado();

      const resposta = await como(intruso).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: cenario.perguntas[0].id,
        textoResposta: 'Resposta de quem não é o candidato',
      });

      expect403(resposta, 'posse', /Esta avaliação pertence a outro candidato/);

      // Nada foi gravado na avaliação alheia.
      const detalhe = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      expect(detalhe.body.questoes[0].respostaAtual).to.equal(undefined);
    });
  });
});
