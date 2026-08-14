'use strict';

/**
 * US-07 — Editar e excluir pergunta
 *
 * Casos de Camada `API` e `Ambas`. O TC10 (mensagens exibidas ao usuário) é de
 * Camada `Web`.
 *
 * A trava central é a RN-07.1: editar e excluir só são permitidos enquanto a
 * pergunta não estiver vinculada a nenhuma avaliação. A pré-condição "vinculada"
 * é montada por `criarPerguntaVinculada`, que cria a pergunta, cria um processo
 * e liga os dois.
 *
 * Referência: wiki, US07-Editar-Excluir-Pergunta.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliador,
  criarPerguntaAberta,
  criarPerguntaFechada,
  criarPerguntaVinculada,
} = require('../../support/factories');
const {
  expectErroDeRegra,
  expectErro400ComTexto,
  expectErroDeValidacao,
  expect403,
} = require('../../support/asserts');
const banco = require('../../support/banco');
const { tituloUnico } = require('../../support/dados');

describe('US-07 — Editar e excluir pergunta', function () {
  // ==========================================================================
  descrever('PATCH /questions/:id — edição @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-07/TC01] Editar pergunta não vinculada a processo | Positivo | CT01', async function () {
      const pergunta = await criarPerguntaAberta(avaliador, { peso: 5 });
      const novoEnunciado = tituloUnico('Enunciado revisado');

      const edicao = await como(avaliador).patch(`/questions/${pergunta.id}`, {
        enunciado: novoEnunciado,
        peso: 8,
      });

      expect(edicao.status, `corpo: ${JSON.stringify(edicao.body)}`).to.equal(200);
      expect(edicao.body).to.include({ enunciado: novoEnunciado, peso: 8 });

      // A alteração precisa ter sido persistida, não só devolvida.
      const detalhe = await como(avaliador).get(`/questions/${pergunta.id}`);
      expect(detalhe.body).to.include({ enunciado: novoEnunciado, peso: 8 });
    });

    it('[US-07/TC02] Editar pergunta vinculada a um processo | Negativo | CT02', async function () {
      // RN-07.1 — a trava protege avaliações já montadas.
      const { pergunta } = await criarPerguntaVinculada(avaliador);

      const edicao = await como(avaliador).patch(`/questions/${pergunta.id}`, {
        enunciado: tituloUnico('Tentativa de alteração'),
      });

      expectErroDeRegra(
        edicao,
        400,
        'Pergunta vinculada a uma avaliação não pode ser editada'
      );
    });

    it('[US-07/TC05] Edição substitui integralmente as alternativas | Borda | CT05 @db', async function () {
      // RN-07.2 — o conjunto de alternativas é substituído, não acrescido.
      const pergunta = await criarPerguntaFechada(avaliador, {
        alternativas: [
          { texto: 'Antiga correta', correta: true },
          { texto: 'Antiga errada A', correta: false },
          { texto: 'Antiga errada B', correta: false },
        ],
      });
      expect(await banco.contarAlternativas(pergunta.id)).to.equal(3);

      const edicao = await como(avaliador).patch(`/questions/${pergunta.id}`, {
        tipo: 'FECHADA',
        alternativas: [
          { texto: 'Nova correta', correta: true },
          { texto: 'Nova errada', correta: false },
        ],
      });

      expect(edicao.status, `corpo: ${JSON.stringify(edicao.body)}`).to.equal(200);
      expect(edicao.body.alternativas).to.have.lengthOf(2);

      // CT05 — as anteriores deixam de existir, e não convivem com as novas.
      const persistidas = await banco.alternativasDe(pergunta.id);
      expect(persistidas, 'o conjunto anterior deve ter sido removido').to.have.lengthOf(2);
      expect(persistidas.map((a) => a.texto).sort()).to.deep.equal([
        'Nova correta',
        'Nova errada',
      ]);
      expect(await banco.alternativasOrfas(), 'nenhuma alternativa órfã').to.equal(0);
    });

    it('[US-07/TC06] Edição com dados inválidos é rejeitada | Negativo | CT06', async function () {
      // CT06 — a edição aplica as mesmas regras do cadastro.
      const aberta = await criarPerguntaAberta(avaliador);
      const fechada = await criarPerguntaFechada(avaliador);

      const pesoZero = await como(avaliador).patch(`/questions/${aberta.id}`, { peso: 0 });
      expectErroDeValidacao(pesoZero, /peso/i);

      const umaAlternativa = await como(avaliador).patch(`/questions/${fechada.id}`, {
        tipo: 'FECHADA',
        alternativas: [{ texto: 'Única', correta: true }],
      });
      expectErro400ComTexto(umaAlternativa, 'Informe ao menos duas alternativas');

      const duasCorretas = await como(avaliador).patch(`/questions/${fechada.id}`, {
        tipo: 'FECHADA',
        alternativas: [
          { texto: 'Primeira', correta: true },
          { texto: 'Segunda', correta: true },
        ],
      });
      expectErro400ComTexto(duasCorretas, 'Marque apenas uma alternativa correta');

      // Nenhuma das tentativas inválidas pode ter alterado a pergunta.
      const detalhe = await como(avaliador).get(`/questions/${fechada.id}`);
      expect(detalhe.body.alternativas).to.have.lengthOf(3);
    });
  });

  // ==========================================================================
  descrever('DELETE /questions/:id — exclusão @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-07/TC03] Excluir pergunta não vinculada a processo | Positivo | CT03', async function () {
      const pergunta = await criarPerguntaAberta(avaliador);

      const exclusao = await como(avaliador).delete(`/questions/${pergunta.id}`);

      expect(exclusao.status, `corpo: ${JSON.stringify(exclusao.body)}`).to.equal(200);
      expect(exclusao.body).to.deep.equal({ mensagem: 'Pergunta excluída' });

      // RN-07.3 — a remoção é definitiva.
      const detalhe = await como(avaliador).get(`/questions/${pergunta.id}`);
      expect(detalhe.status).to.equal(404);

      const listagem = await como(avaliador).get('/questions');
      expect(listagem.body.map((p) => p.id)).to.not.include(pergunta.id);
    });

    it('[US-07/TC04] Excluir pergunta vinculada a um processo | Negativo | CT04', async function () {
      const { pergunta } = await criarPerguntaVinculada(avaliador);

      const exclusao = await como(avaliador).delete(`/questions/${pergunta.id}`);

      expectErroDeRegra(
        exclusao,
        400,
        'Pergunta vinculada a uma avaliação não pode ser excluída'
      );

      // A pergunta continua acessível.
      const detalhe = await como(avaliador).get(`/questions/${pergunta.id}`);
      expect(detalhe.status).to.equal(200);
    });

    it('[US-07/TC07] Alternativas removidas junto com a pergunta excluída | Borda | CT07 @db', async function () {
      // CT07 — nenhuma alternativa órfã pode permanecer no sistema.
      const pergunta = await criarPerguntaFechada(avaliador);
      expect(await banco.contarAlternativas(pergunta.id)).to.equal(3);

      const exclusao = await como(avaliador).delete(`/questions/${pergunta.id}`);
      expect(exclusao.status).to.equal(200);

      expect(await banco.perguntaExiste(pergunta.id), 'a pergunta foi removida').to.equal(false);
      expect(
        await banco.contarAlternativas(pergunta.id),
        'as alternativas foram removidas em cascata'
      ).to.equal(0);
      // Verificação global: a exclusão não pode deixar órfãs em lugar nenhum.
      expect(await banco.alternativasOrfas()).to.equal(0);
    });
  });

  // ==========================================================================
  descrever('Restrição ao dono da pergunta (CT08) @escrita', function () {
    it('[US-07/TC08] Avaliador tenta editar pergunta de outro avaliador | Permissão | CT08', async function () {
      const dono = await novoAvaliador();
      const intruso = await novoAvaliador();
      const pergunta = await criarPerguntaAberta(dono);

      const edicao = await como(intruso).patch(`/questions/${pergunta.id}`, {
        enunciado: tituloUnico('Alteração indevida'),
      });

      // 403 de posse, não de perfil: o intruso é avaliador — a pergunta é que
      // não é dele.
      expect403(edicao, 'posse', /Pergunta pertence a outro avaliador/);

      // O enunciado original permanece.
      const detalhe = await como(dono).get(`/questions/${pergunta.id}`);
      expect(detalhe.body.enunciado).to.equal(pergunta.enunciado);
    });

    it('[US-07/TC09] Avaliador tenta excluir pergunta de outro avaliador | Permissão | CT08', async function () {
      const dono = await novoAvaliador();
      const intruso = await novoAvaliador();
      const pergunta = await criarPerguntaAberta(dono);

      const exclusao = await como(intruso).delete(`/questions/${pergunta.id}`);

      expect403(exclusao, 'posse', /Pergunta pertence a outro avaliador/);

      // A pergunta continua no banco do dono.
      const detalhe = await como(dono).get(`/questions/${pergunta.id}`);
      expect(detalhe.status).to.equal(200);
    });
  });
});
