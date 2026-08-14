'use strict';

/**
 * US-09 — Selecionar perguntas para o processo
 *
 * Casos de Camada `API` e `Ambas`. O TC08 (ordenação na tela) é de Camada `Web`.
 *
 * Referência: wiki, US09-Selecionar-Perguntas.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliador,
  criarProcesso,
  criarPerguntaAberta,
  criarPerguntaFechada,
  vincularPerguntas,
} = require('../../support/factories');
const { expectErroDeRegra } = require('../../support/asserts');

describe('US-09 — Selecionar perguntas para o processo', function () {
  // ==========================================================================
  descrever('POST /processes/:id/questions — vínculo e ordem @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-09/TC01] Adicionar perguntas ao processo | Positivo | CT01', async function () {
      // RN-09.1 — perguntas do banco do próprio avaliador.
      const processo = await criarProcesso(avaliador);
      const primeira = await criarPerguntaAberta(avaliador);
      const segunda = await criarPerguntaFechada(avaliador);

      const vinculo = await como(avaliador).post(`/processes/${processo.id}/questions`, {
        perguntas: [
          { perguntaId: primeira.id, ordem: 1 },
          { perguntaId: segunda.id, ordem: 2 },
        ],
      });

      expect(vinculo.status, `corpo: ${JSON.stringify(vinculo.body)}`).to.equal(201);

      const vinculadas = await como(avaliador).get(`/processes/${processo.id}/questions`);
      expect(vinculadas.status).to.equal(200);
      expect(vinculadas.body.map((p) => p.perguntaId)).to.have.members([
        primeira.id,
        segunda.id,
      ]);

      // O contador do processo acompanha o vínculo.
      const detalhe = await como(avaliador).get(`/processes/${processo.id}`);
      expect(detalhe.body.totalPerguntas).to.equal(2);
    });

    it('[US-09/TC02] Adicionar pergunta pertencente a outro avaliador | Permissão | CT02', async function () {
      // CT02 — a ação precisa ser impedida. A aplicação responde 400, e não 403,
      // porque a consulta já filtra por dono: a pergunta simplesmente "não é
      // encontrada". A mensagem não revela que ela existe e é de outra pessoa —
      // comportamento adequado para uma negativa de acesso.
      const processo = await criarProcesso(avaliador);
      const outro = await novoAvaliador();
      const perguntaAlheia = await criarPerguntaAberta(outro);

      const vinculo = await como(avaliador).post(`/processes/${processo.id}/questions`, {
        perguntas: [{ perguntaId: perguntaAlheia.id, ordem: 1 }],
      });

      expectErroDeRegra(vinculo, 400, 'Uma ou mais perguntas não foram encontradas');

      const vinculadas = await como(avaliador).get(`/processes/${processo.id}/questions`);
      expect(vinculadas.body, 'nada pode ter sido vinculado').to.have.lengthOf(0);
    });

    it('[US-09/TC03] Definir e alterar a ordem das perguntas | Positivo | CT03', async function () {
      // RN-09.2 — a ordem de exibição é decisão do avaliador.
      const processo = await criarProcesso(avaliador);
      const primeira = await criarPerguntaAberta(avaliador);
      const segunda = await criarPerguntaAberta(avaliador);
      const terceira = await criarPerguntaAberta(avaliador);

      await como(avaliador).post(`/processes/${processo.id}/questions`, {
        perguntas: [
          { perguntaId: primeira.id, ordem: 1 },
          { perguntaId: segunda.id, ordem: 2 },
          { perguntaId: terceira.id, ordem: 3 },
        ],
      });

      const inicial = await como(avaliador).get(`/processes/${processo.id}/questions`);
      expect(inicial.body.map((p) => p.perguntaId)).to.deep.equal([
        primeira.id,
        segunda.id,
        terceira.id,
      ]);

      // Reenviar com outra ordem reordena, sem duplicar o vínculo.
      const reordenacao = await como(avaliador).post(`/processes/${processo.id}/questions`, {
        perguntas: [
          { perguntaId: terceira.id, ordem: 1 },
          { perguntaId: primeira.id, ordem: 2 },
          { perguntaId: segunda.id, ordem: 3 },
        ],
      });
      expect(reordenacao.status).to.equal(201);

      const final = await como(avaliador).get(`/processes/${processo.id}/questions`);
      expect(final.body, 'reordenar não pode criar vínculos novos').to.have.lengthOf(3);
      expect(final.body.map((p) => p.perguntaId)).to.deep.equal([
        terceira.id,
        primeira.id,
        segunda.id,
      ]);
      expect(final.body.map((p) => p.ordem)).to.deep.equal([1, 2, 3]);
    });

    it('[US-09/TC04] Peso da pergunta preservado dentro do processo | Borda | CT04', async function () {
      // RN-09.3 — cada pergunta leva o próprio peso para dentro do processo.
      const processo = await criarProcesso(avaliador);
      const leve = await criarPerguntaAberta(avaliador, { peso: 3 });
      const pesada = await criarPerguntaFechada(avaliador, { peso: 25 });

      await vincularPerguntas(avaliador, processo.id, [leve, pesada]);

      const vinculadas = await como(avaliador).get(`/processes/${processo.id}/questions`);
      const porId = Object.fromEntries(vinculadas.body.map((p) => [p.perguntaId, p]));

      expect(porId[leve.id].peso, 'peso preservado').to.equal(3);
      expect(porId[pesada.id].peso, 'peso preservado').to.equal(25);
    });

    it('[US-09/TC05] Pergunta já vinculada não é oferecida na seleção | Borda | CT05', async function () {
      // RN-09.5. A API não expõe uma rota de "perguntas disponíveis para
      // seleção" — quem monta essa lista é a interface, subtraindo de
      // GET /questions as que já constam em GET /processes/:id/questions.
      //
      // O que cabe verificar nesta camada é que o dado necessário para essa
      // subtração existe e é confiável, e que reenviar uma pergunta já
      // vinculada não a duplica.
      const processo = await criarProcesso(avaliador);
      const vinculada = await criarPerguntaAberta(avaliador);
      const disponivel = await criarPerguntaAberta(avaliador);

      await vincularPerguntas(avaliador, processo.id, vinculada);

      const noBanco = await como(avaliador).get('/questions');
      const jaNoProcesso = await como(avaliador).get(`/processes/${processo.id}/questions`);

      const idsVinculados = jaNoProcesso.body.map((p) => p.perguntaId);
      const paraSelecionar = noBanco.body
        .map((p) => p.id)
        .filter((id) => !idsVinculados.includes(id));

      expect(idsVinculados).to.include(vinculada.id);
      expect(paraSelecionar, 'a já vinculada sai da seleção').to.not.include(vinculada.id);
      expect(paraSelecionar, 'a ainda não vinculada permanece').to.include(disponivel.id);

      // Reenviar a mesma pergunta não cria um segundo vínculo.
      await vincularPerguntas(avaliador, processo.id, vinculada);
      const depois = await como(avaliador).get(`/processes/${processo.id}/questions`);
      expect(depois.body, 'o vínculo não pode duplicar').to.have.lengthOf(1);
    });

    it('[US-09/TC06] Listar perguntas vinculadas na ordem definida | Positivo | CT06', async function () {
      const processo = await criarProcesso(avaliador);
      const alfa = await criarPerguntaAberta(avaliador, { peso: 7 });
      const beta = await criarPerguntaFechada(avaliador, { peso: 4 });

      await como(avaliador).post(`/processes/${processo.id}/questions`, {
        perguntas: [
          { perguntaId: beta.id, ordem: 1 },
          { perguntaId: alfa.id, ordem: 2 },
        ],
      });

      const vinculadas = await como(avaliador).get(`/processes/${processo.id}/questions`);

      expect(vinculadas.status).to.equal(200);
      expect(vinculadas.body).to.have.lengthOf(2);
      // A listagem já vem ordenada, sem exigir ordenação do cliente.
      expect(vinculadas.body.map((p) => p.ordem)).to.deep.equal([1, 2]);
      expect(vinculadas.body[0]).to.include({
        perguntaId: beta.id,
        tipo: 'FECHADA',
        peso: 4,
      });
      expect(vinculadas.body[1]).to.include({
        perguntaId: alfa.id,
        tipo: 'ABERTA',
        peso: 7,
      });
      vinculadas.body.forEach((p) =>
        expect(p, 'a listagem traz o enunciado').to.have.property('enunciado').that.is.a('string')
      );
    });
  });

  // ==========================================================================
  descrever('Pré-requisito de publicação (CT07) @escrita', function () {
    it('[US-09/TC07] Publicar processo sem nenhuma pergunta | Negativo | CT07', async function () {
      // RN-09.4 — ao menos uma pergunta para publicar.
      const avaliador = await novoAvaliador();
      const processo = await criarProcesso(avaliador);

      const publicacao = await como(avaliador).patch(`/processes/${processo.id}/publish`);

      expectErroDeRegra(publicacao, 400, 'Adicione ao menos uma pergunta antes de publicar');

      const detalhe = await como(avaliador).get(`/processes/${processo.id}`);
      expect(detalhe.body.status, 'o processo continua em rascunho').to.equal('RASCUNHO');
    });
  });
});
