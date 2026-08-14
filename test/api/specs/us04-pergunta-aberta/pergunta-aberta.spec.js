'use strict';

/**
 * US-04 — Cadastrar pergunta aberta
 *
 * Casos de Camada `API` e `Ambas`. O TC08 (feedback no formulário) é de Camada `Web`.
 *
 * Referência: wiki, US04-Pergunta-Aberta.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const { novoAvaliador, criarPerguntaAberta } = require('../../support/factories');
const {
  expectErroDeValidacao,
  expect403,
  expectShape,
} = require('../../support/asserts');
const { tituloUnico } = require('../../support/dados');

describe('US-04 — Cadastrar pergunta aberta', function () {
  // ==========================================================================
  descrever('POST /questions — pergunta aberta válida @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-04/TC01] Cadastro de pergunta aberta válida | Positivo | CT01, CT04', async function () {
      const enunciado = tituloUnico('Descreva o que é uma condição de teste');

      const criacao = await como(avaliador).post('/questions', {
        enunciado,
        tipo: 'ABERTA',
        peso: 10,
        instrucoes: 'Responda em até 10 linhas.',
      });

      expect(criacao.status, `corpo: ${JSON.stringify(criacao.body)}`).to.equal(201);
      expectShape(criacao.body, {
        id: 'string',
        enunciado: 'string',
        tipo: 'string',
        peso: 'number',
        criadoEm: 'string',
      });
      expect(criacao.body).to.include({ enunciado, tipo: 'ABERTA', peso: 10 });

      // CT04 — a pergunta passa a constar na listagem do avaliador.
      const listagem = await como(avaliador).get('/questions');
      expect(listagem.status).to.equal(200);
      expect(listagem.body.map((p) => p.id)).to.include(criacao.body.id);
    });

    it('[US-04/TC05] Cadastro sem instruções de resposta | Borda | CT03', async function () {
      // RN-04.3 — as instruções são opcionais.
      const criacao = await como(avaliador).post('/questions', {
        enunciado: tituloUnico('Pergunta sem instruções'),
        tipo: 'ABERTA',
        peso: 5,
      });

      expect(criacao.status).to.equal(201);
      expect(criacao.body.instrucoes, 'ausência de instruções vira null').to.equal(null);
    });

    it('[US-04/TC06] Pergunta aberta criada sem alternativas e sem gabarito | Borda | CT05', async function () {
      // RN-04.4 — perguntas abertas não têm gabarito; a correção é manual.
      const pergunta = await criarPerguntaAberta(avaliador);

      const detalhe = await como(avaliador).get(`/questions/${pergunta.id}`);
      expect(detalhe.status).to.equal(200);
      expect(detalhe.body.gabarito, 'pergunta aberta não tem gabarito').to.equal(null);
      expect(
        detalhe.body.alternativas || [],
        'pergunta aberta não tem alternativas'
      ).to.have.lengthOf(0);
    });
  });

  // ==========================================================================
  descrever('POST /questions — validações da pergunta aberta @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-04/TC02] Cadastro sem enunciado | Negativo | CT01', async function () {
      const resposta = await como(avaliador).post('/questions', {
        tipo: 'ABERTA',
        peso: 10,
      });

      expectErroDeValidacao(resposta, /enunciado/i);
    });

    it('[US-04/TC03] Cadastro sem peso | Negativo | CT01', async function () {
      // RN-04.1 — o peso é obrigatório.
      //
      // O critério de aceitação exige a mensagem "Informe o peso da pergunta".
      // A aplicação emite os textos padrão do validador. A asserção segue o
      // requisito e por isso FALHA — ver ACHADOS.md.
      const resposta = await como(avaliador).post('/questions', {
        enunciado: tituloUnico('Pergunta sem peso'),
        tipo: 'ABERTA',
      });

      const corpo = expectErroDeValidacao(resposta, /peso/i);
      expect(
        corpo.message,
        'o critério de aceitação da US-04 exige a mensagem "Informe o peso da pergunta"'
      ).to.include('Informe o peso da pergunta');
    });

    it('[US-04/TC04] Cadastro com peso zero ou negativo | Negativo | CT02', async function () {
      // RN-04.2 — o peso precisa ser positivo.
      for (const peso of [0, -1, -10]) {
        const resposta = await como(avaliador).post('/questions', {
          enunciado: tituloUnico('Pergunta com peso inválido'),
          tipo: 'ABERTA',
          peso,
        });

        const corpo = expectErroDeValidacao(resposta, /peso/i);
        expect(corpo.message, `peso ${peso}`).to.include('O peso deve ser maior que zero');
      }
    });
  });

  // ==========================================================================
  descrever('Isolamento do banco de perguntas (CT06) @escrita', function () {
    it('[US-04/TC07] Pergunta criada visível apenas para o seu autor | Permissão | CT06', async function () {
      const autor = await novoAvaliador();
      const outro = await novoAvaliador();
      const pergunta = await criarPerguntaAberta(autor);

      // Não aparece na listagem do outro avaliador...
      const listagem = await como(outro).get('/questions');
      expect(listagem.status).to.equal(200);
      expect(listagem.body.map((p) => p.id)).to.not.include(pergunta.id);

      // ...nem pode ser acessada diretamente por ele.
      const detalhe = await como(outro).get(`/questions/${pergunta.id}`);
      expect403(detalhe, 'posse', /Pergunta pertence a outro avaliador/);
    });
  });
});
