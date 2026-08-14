'use strict';

/**
 * US-05 — Cadastrar pergunta fechada
 *
 * Casos de Camada `API` e `Ambas`. O TC10 (feedback na montagem das
 * alternativas) é de Camada `Web`.
 *
 * Nota sobre as validações de alternativas: a mesma mensagem pode vir de duas
 * origens diferentes. Com uma alternativa, quem dispara é o `@ArrayMinSize` do
 * DTO e `message` é um array; sem o campo `alternativas`, a validação do DTO é
 * pulada (o campo é opcional) e quem dispara é a regra no serviço, com `message`
 * string. Por isso as asserções usam `expectErro400ComTexto`, que aceita os dois
 * formatos.
 *
 * Referência: wiki, US05-Pergunta-Fechada.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliador,
  criarPerguntaFechada,
  alternativasPadrao,
} = require('../../support/factories');
const {
  expectErro400ComTexto,
  expectErroDeValidacao,
  expect403,
  expectShape,
} = require('../../support/asserts');
const banco = require('../../support/banco');
const { tituloUnico } = require('../../support/dados');

/** Corpo válido mínimo de pergunta fechada. */
function fechadaValida(sobrescritas = {}) {
  return {
    enunciado: tituloUnico('Qual afirmação define uma condição de teste'),
    tipo: 'FECHADA',
    peso: 10,
    alternativas: alternativasPadrao(),
    ...sobrescritas,
  };
}

describe('US-05 — Cadastrar pergunta fechada', function () {
  // ==========================================================================
  descrever('POST /questions — pergunta fechada válida @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-05/TC01] Cadastro de pergunta fechada válida | Positivo | CT01, CT06', async function () {
      const corpo = fechadaValida();
      const criacao = await como(avaliador).post('/questions', corpo);

      expect(criacao.status, `corpo: ${JSON.stringify(criacao.body)}`).to.equal(201);
      expectShape(criacao.body, {
        id: 'string',
        enunciado: 'string',
        tipo: 'string',
        peso: 'number',
        alternativas: 'array',
      });
      expect(criacao.body).to.include({ tipo: 'FECHADA', peso: 10 });
      expect(criacao.body.alternativas).to.have.lengthOf(3);

      // CT06 — a pergunta consta na listagem do avaliador.
      const listagem = await como(avaliador).get('/questions');
      expect(listagem.body.map((p) => p.id)).to.include(criacao.body.id);
    });

    it('[US-05/TC04] Cadastro com exatamente duas alternativas | Borda | CT02', async function () {
      // RN-05.2 — duas é o mínimo aceito, não o mínimo rejeitado.
      const criacao = await como(avaliador).post(
        '/questions',
        fechadaValida({
          alternativas: [
            { texto: 'Verdadeiro', correta: true },
            { texto: 'Falso', correta: false },
          ],
        })
      );

      expect(criacao.status, `corpo: ${JSON.stringify(criacao.body)}`).to.equal(201);
      expect(criacao.body.alternativas).to.have.lengthOf(2);
    });

    it('[US-05/TC08] Alternativas e gabarito persistidos corretamente | Positivo | CT06 @db', async function () {
      const alternativas = [
        { texto: 'Um aspecto testável do sistema', correta: true },
        { texto: 'Um passo detalhado de execução', correta: false },
        { texto: 'Um relatório de defeito', correta: false },
      ];
      const pergunta = await criarPerguntaFechada(avaliador, { alternativas });

      // Pela API: o detalhe traz as alternativas com a indicação da correta.
      const detalhe = await como(avaliador).get(`/questions/${pergunta.id}`);
      expect(detalhe.status).to.equal(200);
      expect(detalhe.body.alternativas).to.have.lengthOf(3);

      const corretas = detalhe.body.alternativas.filter((a) => a.correta);
      expect(corretas, 'exatamente uma alternativa correta').to.have.lengthOf(1);
      expect(corretas[0].texto).to.equal('Um aspecto testável do sistema');

      // Pelo banco: o conjunto foi persistido por inteiro, não só o que a
      // resposta devolveu.
      const persistidas = await banco.alternativasDe(pergunta.id);
      expect(persistidas).to.have.lengthOf(3);
      expect(persistidas.filter((a) => a.correta)).to.have.lengthOf(1);
      expect(persistidas.map((a) => a.texto).sort()).to.deep.equal(
        alternativas.map((a) => a.texto).sort()
      );
    });
  });

  // ==========================================================================
  descrever('POST /questions — validações da pergunta fechada @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-05/TC02] Cadastro sem campos obrigatórios | Negativo | CT01', async function () {
      // RN-05.1 — enunciado, peso, alternativas e a correta são obrigatórios.
      const variacoes = [
        { descricao: 'sem enunciado', remover: ['enunciado'], esperado: /enunciado/i },
        { descricao: 'sem peso', remover: ['peso'], esperado: /peso/i },
        { descricao: 'sem tipo', remover: ['tipo'], esperado: /tipo/i },
      ];

      for (const { descricao, remover, esperado } of variacoes) {
        const corpo = fechadaValida();
        for (const campo of remover) delete corpo[campo];

        const resposta = await como(avaliador).post('/questions', corpo);
        expectErroDeValidacao(resposta, esperado);
        expect(resposta.status, `variação: ${descricao}`).to.equal(400);
      }

      // Sem o campo `alternativas` a validação do DTO não dispara (é opcional):
      // quem barra é a regra de negócio, com mensagem em formato string.
      const semAlternativas = fechadaValida();
      delete semAlternativas.alternativas;
      const resposta = await como(avaliador).post('/questions', semAlternativas);
      expectErro400ComTexto(resposta, 'Informe ao menos duas alternativas');
    });

    it('[US-05/TC03] Cadastro com apenas uma alternativa | Negativo | CT02', async function () {
      // RN-05.2 — mínimo de duas alternativas.
      const resposta = await como(avaliador).post(
        '/questions',
        fechadaValida({ alternativas: [{ texto: 'Única', correta: true }] })
      );

      expectErro400ComTexto(resposta, 'Informe ao menos duas alternativas');
    });

    it('[US-05/TC05] Cadastro sem indicar a alternativa correta | Negativo | CT03', async function () {
      // RN-05.1 — o gabarito é obrigatório.
      const resposta = await como(avaliador).post(
        '/questions',
        fechadaValida({
          alternativas: [
            { texto: 'Primeira', correta: false },
            { texto: 'Segunda', correta: false },
          ],
        })
      );

      expectErro400ComTexto(resposta, 'Indique a alternativa correta');
    });

    it('[US-05/TC06] Cadastro marcando duas alternativas como corretas | Negativo | CT04', async function () {
      // RN-05.3 — apenas uma alternativa pode ser a correta.
      const resposta = await como(avaliador).post(
        '/questions',
        fechadaValida({
          alternativas: [
            { texto: 'Primeira', correta: true },
            { texto: 'Segunda', correta: true },
            { texto: 'Terceira', correta: false },
          ],
        })
      );

      expectErro400ComTexto(resposta, 'Marque apenas uma alternativa correta');
    });

    it('[US-05/TC07] Cadastro com peso zero ou negativo | Negativo | CT05', async function () {
      // RN-05.4 — o peso precisa ser positivo, valendo o mesmo da pergunta aberta.
      for (const peso of [0, -5]) {
        const resposta = await como(avaliador).post('/questions', fechadaValida({ peso }));
        const corpo = expectErroDeValidacao(resposta, /peso/i);
        expect(corpo.message, `peso ${peso}`).to.include('O peso deve ser maior que zero');
      }
    });
  });

  // ==========================================================================
  descrever('Isolamento do banco de perguntas (CT07) @escrita', function () {
    it('[US-05/TC09] Pergunta vinculada ao avaliador que a criou | Permissão | CT07', async function () {
      const autor = await novoAvaliador();
      const outro = await novoAvaliador();
      const pergunta = await criarPerguntaFechada(autor);

      const listagem = await como(outro).get('/questions');
      expect(listagem.body.map((p) => p.id)).to.not.include(pergunta.id);

      const detalhe = await como(outro).get(`/questions/${pergunta.id}`);
      expect403(detalhe, 'posse', /Pergunta pertence a outro avaliador/);

      // O autor continua com acesso normal.
      const doAutor = await como(autor).get(`/questions/${pergunta.id}`);
      expect(doAutor.status).to.equal(200);
    });
  });
});
