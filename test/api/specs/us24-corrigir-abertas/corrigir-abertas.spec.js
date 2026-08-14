'use strict';

/**
 * US-24 — Corrigir questões abertas
 *
 * Casos de Camada `API` e `Ambas`. O TC09 (tela de correção) é de Camada `Web`.
 *
 * Atenção ao corpo da requisição: a wiki documenta `{"pontuacao": 8}`, mas o DTO
 * espera `pontos`. Com `forbidNonWhitelisted` ativo, o nome documentado é
 * rejeitado. Ver ACHADOS.md.
 *
 * Referência: wiki, US24-Corrigir-Abertas.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliador,
  montarProvaEmAndamento,
  montarProvaEnviada,
  verCorrecao,
  corrigirAberta,
  salvarResposta,
} = require('../../support/factories');
const {
  expectErroDeRegra,
  expectErroDeValidacao,
  expect403,
} = require('../../support/asserts');

/** Cenário enviado com uma aberta de peso conhecido, pronta para correção. */
async function provaComAbertaParaCorrigir(peso = 10) {
  const cenario = await montarProvaEnviada({
    perguntas: [{ tipo: 'ABERTA', peso }],
  });
  const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
  const aberta = correcao.respostas.find((r) => r.tipo === 'ABERTA');
  return { ...cenario, aberta };
}

describe('US-24 — Corrigir questões abertas', function () {
  // ==========================================================================
  descrever('PUT /answers/:id/grade — faixa de pontuação (RN-24.1) @escrita', function () {
    it('[US-24/TC01] Atribuir pontuação válida a uma questão aberta | Positivo | CT02', async function () {
      const cenario = await provaComAbertaParaCorrigir(10);

      const correcao = await como(cenario.avaliador).put(
        `/answers/${cenario.aberta.respostaId}/grade`,
        { pontos: 8 }
      );

      expect(correcao.status, `corpo: ${JSON.stringify(correcao.body)}`).to.equal(200);
      expect(correcao.body).to.have.property('mensagem', 'Correção registrada');

      const depois = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const questao = depois.respostas.find(
        (r) => r.respostaId === cenario.aberta.respostaId
      );
      expect(questao.pontosObtidos).to.equal(8);
    });

    it('[US-24/TC02] Atribuir pontuação acima do peso da questão | Negativo | CT01', async function () {
      const cenario = await provaComAbertaParaCorrigir(10);

      const correcao = await como(cenario.avaliador).put(
        `/answers/${cenario.aberta.respostaId}/grade`,
        { pontos: 12 }
      );

      expectErroDeRegra(correcao, 400, 'A pontuação não pode exceder o peso da questão');

      const depois = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      expect(
        depois.respostas.find((r) => r.respostaId === cenario.aberta.respostaId)
          .pontosObtidos,
        'a questão continua sem pontuação'
      ).to.equal(null);
    });

    it('[US-24/TC03] Atribuir pontuação negativa | Negativo | CT01', async function () {
      const cenario = await provaComAbertaParaCorrigir(10);

      const correcao = await como(cenario.avaliador).put(
        `/answers/${cenario.aberta.respostaId}/grade`,
        { pontos: -1 }
      );

      // Aqui quem barra é o validador do DTO, e não a regra no serviço — por
      // isso `message` vem como lista.
      expectErroDeValidacao(correcao, /pontuação não pode ser negativa/i);
    });

    it('[US-24/TC04] Atribuir pontuação exatamente igual ao peso da questão | Borda | CT01', async function () {
      // O peso é o limite aceito, não o primeiro valor recusado.
      const cenario = await provaComAbertaParaCorrigir(10);

      const correcao = await como(cenario.avaliador).put(
        `/answers/${cenario.aberta.respostaId}/grade`,
        { pontos: 10 }
      );

      expect(correcao.status, `corpo: ${JSON.stringify(correcao.body)}`).to.equal(200);

      const depois = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      expect(
        depois.respostas.find((r) => r.respostaId === cenario.aberta.respostaId)
          .pontosObtidos
      ).to.equal(10);

      // Zero também é válido.
      await corrigirAberta(cenario.avaliador, cenario.aberta.respostaId, 0);
      const comZero = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      expect(
        comZero.respostas.find((r) => r.respostaId === cenario.aberta.respostaId)
          .pontosObtidos
      ).to.equal(0);
    });
  });

  // ==========================================================================
  descrever('PUT /answers/:id/grade — observação e alteração @escrita', function () {
    it('[US-24/TC05] Registrar observação na correção | Positivo | CT03', async function () {
      // RN-24.2 — observação por questão corrigida.
      const cenario = await provaComAbertaParaCorrigir(10);
      const observacao = 'Boa resposta, faltou citar a diferença para caso de teste.';

      const correcao = await como(cenario.avaliador).put(
        `/answers/${cenario.aberta.respostaId}/grade`,
        { pontos: 7, observacao }
      );

      expect(correcao.status).to.equal(200);

      const depois = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const questao = depois.respostas.find(
        (r) => r.respostaId === cenario.aberta.respostaId
      );
      expect(questao.pontosObtidos).to.equal(7);
      expect(questao.observacao).to.equal(observacao);
    });

    it('[US-24/TC06] Alterar uma pontuação já atribuída | Borda | CT04', async function () {
      // CT04 — a nova pontuação substitui a anterior, não se soma a ela.
      const cenario = await provaComAbertaParaCorrigir(10);

      await corrigirAberta(cenario.avaliador, cenario.aberta.respostaId, 3, 'Primeira leitura');
      await corrigirAberta(cenario.avaliador, cenario.aberta.respostaId, 9, 'Após revisão');

      const depois = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const questao = depois.respostas.find(
        (r) => r.respostaId === cenario.aberta.respostaId
      );

      expect(questao.pontosObtidos, 'vale a última pontuação').to.equal(9);
      expect(questao.observacao, 'a observação também é substituída').to.equal('Após revisão');
    });
  });

  // ==========================================================================
  descrever('PUT /answers/:id/grade — estado e posse @escrita', function () {
    it('[US-24/TC07] Corrigir avaliação que ainda não foi enviada | Negativo | CT05', async function () {
      // CT05 — corrigir só faz sentido depois do envio: antes disso o candidato
      // ainda pode mudar a resposta, e a pontuação ficaria sobre um texto que
      // deixou de existir.
      //
      // `AnswersService.grade` não verifica o status da tentativa, então a
      // correção é aceita com 200. A asserção segue o requisito e por isso
      // FALHA — ver ACHADOS.md.
      const cenario = await montarProvaEmAndamento({ perguntas: [{ tipo: 'ABERTA', peso: 10 }] });

      // A resposta precisa existir para ter um identificador a corrigir.
      await salvarResposta(cenario.candidato, {
        tentativaId: cenario.tentativa.id,
        perguntaId: cenario.perguntas[0].id,
        textoResposta: 'Rascunho que o candidato ainda pode alterar.',
      });

      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const aberta = correcao.respostas.find((r) => r.tipo === 'ABERTA');
      expect(aberta.respostaId, 'a resposta em rascunho já tem identificador').to.be.a('string');

      const tentativaDeCorrigir = await como(cenario.avaliador).put(
        `/answers/${aberta.respostaId}/grade`,
        { pontos: 8 }
      );

      expect(
        tentativaDeCorrigir.status,
        'corrigir uma avaliação ainda em andamento deveria ser impedido'
      ).to.not.equal(200);
    });

    it('[US-24/TC08] Outro avaliador tenta corrigir a avaliação | Permissão | CT06', async function () {
      // RN-24.3 — apenas o avaliador responsável pelo processo corrige.
      const cenario = await provaComAbertaParaCorrigir(10);
      const intruso = await novoAvaliador();

      const correcao = await como(intruso).put(
        `/answers/${cenario.aberta.respostaId}/grade`,
        { pontos: 10 }
      );

      // 403 de posse: o intruso É avaliador — a avaliação é que não é dele.
      expect403(correcao, 'posse', /Esta resposta pertence a outro avaliador/);

      const depois = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      expect(
        depois.respostas.find((r) => r.respostaId === cenario.aberta.respostaId)
          .pontosObtidos,
        'nada pode ter sido pontuado'
      ).to.equal(null);
    });
  });
});
