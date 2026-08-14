'use strict';

/**
 * US-08 — Criar processo avaliativo
 *
 * Casos de Camada `API` e `Ambas`. O TC11 (feedback no formulário) é de Camada `Web`.
 *
 * Atenção ao nome do campo: a wiki documenta `tempoLimiteMinutos`, mas o DTO
 * espera `tempoMinutos`. Como o `ValidationPipe` roda com
 * `forbidNonWhitelisted`, enviar o nome documentado resulta em 400. Os testes
 * usam o campo real; a divergência está registrada em ACHADOS.md.
 *
 * Referência: wiki, US08-Criar-Processo.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const { novoAvaliador, criarProcesso } = require('../../support/factories');
const {
  expectErroDeRegra,
  expectErroDeValidacao,
  expect403,
  expectShape,
} = require('../../support/asserts');
const { tituloUnico, emDias } = require('../../support/dados');

/** Corpo válido mínimo de processo. */
function processoValido(sobrescritas = {}) {
  return {
    titulo: tituloUnico('Processo Seletivo QA'),
    tempoMinutos: 60,
    notaMinima: 70,
    modoAprovacao: 'AUTOMATICO',
    ...sobrescritas,
  };
}

describe('US-08 — Criar processo avaliativo', function () {
  // ==========================================================================
  descrever('POST /processes — criação válida @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-08/TC01] Criar processo com configurações completas | Positivo | CT01, CT06', async function () {
      const corpo = processoValido({
        descricao: 'Avaliação técnica para a vaga de QA Trainee',
        exibirGabarito: true,
      });

      const criacao = await como(avaliador).post('/processes', corpo);

      expect(criacao.status, `corpo: ${JSON.stringify(criacao.body)}`).to.equal(201);
      expectShape(criacao.body, {
        id: 'string',
        titulo: 'string',
        tempoMinutos: 'number',
        notaMinima: 'number',
        modoAprovacao: 'string',
        status: 'string',
        criadoEm: 'string',
      });
      expect(criacao.body).to.include({
        titulo: corpo.titulo,
        tempoMinutos: 60,
        notaMinima: 70,
        modoAprovacao: 'AUTOMATICO',
      });
      // RN-08.5 — nasce como rascunho.
      expect(criacao.body.status).to.equal('RASCUNHO');
    });

    it('[US-08/TC06] Criar processo sem datas de início e fim | Borda | CT04', async function () {
      // RN-08.3 — sem datas, o processo fica aberto até o encerramento manual.
      const corpo = processoValido();
      expect(corpo).to.not.have.property('dataInicio');
      expect(corpo).to.not.have.property('dataFim');

      const criacao = await como(avaliador).post('/processes', corpo);

      expect(criacao.status).to.equal(201);
      expect(criacao.body.dataInicio).to.equal(null);
      expect(criacao.body.dataFim).to.equal(null);
    });

    it('[US-08/TC08] Processo criado permanece como rascunho | Borda | CT06', async function () {
      // CT06 — enquanto rascunho, o processo não chega aos candidatos.
      const processo = await criarProcesso(avaliador);
      expect(processo.status).to.equal('RASCUNHO');

      const detalhe = await como(avaliador).get(`/processes/${processo.id}`);
      expect(detalhe.status).to.equal(200);
      expect(detalhe.body.status, 'o status permanece rascunho até a publicação')
        .to.equal('RASCUNHO');
    });

    it('[US-08/TC09] Configuração de exibição de gabarito persistida | Positivo | CT07', async function () {
      // RN-08.4 — a decisão sobre exibir o gabarito é do avaliador.
      const comGabarito = await criarProcesso(avaliador, { exibirGabarito: true });
      expect(comGabarito.exibirGabarito).to.equal(true);
      const detalheCom = await como(avaliador).get(`/processes/${comGabarito.id}`);
      expect(detalheCom.body.exibirGabarito).to.equal(true);

      const semGabarito = await criarProcesso(avaliador, { exibirGabarito: false });
      expect(semGabarito.exibirGabarito).to.equal(false);
      const detalheSem = await como(avaliador).get(`/processes/${semGabarito.id}`);
      expect(detalheSem.body.exibirGabarito).to.equal(false);

      // Omitir o campo equivale a não exibir.
      const padrao = await como(avaliador).post('/processes', processoValido());
      expect(padrao.body.exibirGabarito, 'o padrão é não exibir o gabarito').to.equal(false);
    });
  });

  // ==========================================================================
  descrever('POST /processes — validações @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-08/TC02] Criar processo sem nota mínima | Negativo | CT01', async function () {
      // RN-08.1 — a nota mínima é obrigatória.
      //
      // O critério de aceitação exige "Informe a nota mínima de aprovação". A
      // aplicação emite os textos padrão do validador. A asserção segue o
      // requisito e por isso FALHA — mesma classe do A-02, ver ACHADOS.md.
      const corpo = processoValido();
      delete corpo.notaMinima;

      const resposta = await como(avaliador).post('/processes', corpo);

      const detalhe = expectErroDeValidacao(resposta, /nota/i);
      expect(
        detalhe.message,
        'o critério de aceitação da US-08 exige a mensagem "Informe a nota mínima de aprovação"'
      ).to.include('Informe a nota mínima de aprovação');
    });

    it('[US-08/TC03] Criar processo sem tempo limite | Negativo | CT01', async function () {
      const corpo = processoValido();
      delete corpo.tempoMinutos;

      const resposta = await como(avaliador).post('/processes', corpo);
      expectErroDeValidacao(resposta, /tempo/i);
    });

    it('[US-08/TC04] Criar processo com modo de aprovação inválido | Negativo | CT02', async function () {
      // RN-08.2 — apenas automático, manual ou ambos.
      for (const modo of ['SUPERVISIONADO', 'automatico', '', 'null']) {
        const resposta = await como(avaliador).post(
          '/processes',
          processoValido({ modoAprovacao: modo })
        );
        const corpo = expectErroDeValidacao(resposta, /modo/i);
        expect(corpo.message, `modo "${modo}"`).to.include('Modo de aprovação inválido');
      }

      // Os três valores previstos são aceitos.
      for (const modo of ['AUTOMATICO', 'MANUAL', 'AMBOS']) {
        const resposta = await como(avaliador).post(
          '/processes',
          processoValido({ modoAprovacao: modo })
        );
        expect(resposta.status, `modo "${modo}" deveria ser aceito`).to.equal(201);
        expect(resposta.body.modoAprovacao).to.equal(modo);
      }
    });

    it('[US-08/TC05] Criar processo com tempo limite ou nota mínima fora da faixa | Negativo | CT03', async function () {
      // CT03 — faixa e formato de tempo limite e nota mínima.
      const invalidos = [
        { descricao: 'tempo zero', corpo: { tempoMinutos: 0 }, padrao: /tempo/i },
        { descricao: 'tempo negativo', corpo: { tempoMinutos: -30 }, padrao: /tempo/i },
        { descricao: 'tempo fracionado', corpo: { tempoMinutos: 1.5 }, padrao: /tempo/i },
        { descricao: 'nota negativa', corpo: { notaMinima: -1 }, padrao: /nota/i },
        { descricao: 'nota acima de 100', corpo: { notaMinima: 101 }, padrao: /nota/i },
      ];

      for (const { descricao, corpo, padrao } of invalidos) {
        const resposta = await como(avaliador).post('/processes', processoValido(corpo));
        expectErroDeValidacao(resposta, padrao);
        expect(resposta.status, `variação: ${descricao}`).to.equal(400);
      }

      // Os extremos válidos da nota são aceitos.
      for (const notaMinima of [0, 100]) {
        const resposta = await como(avaliador).post(
          '/processes',
          processoValido({ notaMinima })
        );
        expect(resposta.status, `nota ${notaMinima} deveria ser aceita`).to.equal(201);
      }
    });

    it('[US-08/TC07] Criar processo com data de fim anterior à de início | Negativo | CT05', async function () {
      // CT05 — coerência entre as datas quando informadas.
      const resposta = await como(avaliador).post(
        '/processes',
        processoValido({ dataInicio: emDias(10), dataFim: emDias(3) })
      );

      expectErroDeRegra(
        resposta,
        400,
        'A data de início não pode ser posterior à data de fim'
      );
    });
  });

  // ==========================================================================
  descrever('Isolamento entre avaliadores (CT08) @escrita', function () {
    it('[US-08/TC10] Processo visível apenas para o avaliador que o criou | Permissão | CT08', async function () {
      const dono = await novoAvaliador();
      const outro = await novoAvaliador();
      const processo = await criarProcesso(dono);

      const listagem = await como(outro).get('/processes');
      expect(listagem.status).to.equal(200);
      expect(listagem.body.map((p) => p.id)).to.not.include(processo.id);

      const detalhe = await como(outro).get(`/processes/${processo.id}`);
      expect403(detalhe, 'posse', /Processo pertence a outro avaliador/);

      // O dono continua com acesso.
      const doDono = await como(dono).get(`/processes/${processo.id}`);
      expect(doDono.status).to.equal(200);
    });
  });
});
