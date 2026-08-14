'use strict';

/**
 * US-02 — Acessos distintos por papel
 *
 * Casos de Camada `API` e `Ambas`. O TC07 (menu não exibe funções incompatíveis)
 * é de Camada `Web`.
 *
 * Nota sobre a ordem do pipeline do Nest: middleware de autenticação, depois
 * guard de perfil, depois pipe de validação. Como o guard roda antes da
 * validação do corpo, um usuário sem permissão recebe 403 mesmo enviando dados
 * inválidos ou identificadores inexistentes. Os casos abaixo aproveitam isso e
 * dispensam montar massa só para provar uma negativa de permissão.
 *
 * Referência: wiki, US02-Acessos-por-Papel.md
 */
const { expect } = require('chai');
const { anonimo, como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const { novoAvaliador, novoAvaliado, criarProcesso } = require('../../support/factories');
const { expect403, expectErroDeRegra, expectEnvelopeDeErro } = require('../../support/asserts');

// Identificador bem formado e inexistente. Serve para exercitar rotas com
// parâmetro sem precisar de massa: o guard rejeita antes de qualquer consulta.
const UUID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';

describe('US-02 — Acessos distintos por papel', function () {
  // ==========================================================================
  descrever('Funções de avaliador negadas ao avaliado (RN-02.1) @escrita', function () {
    let avaliado;

    before(async function () {
      avaliado = await novoAvaliado();
    });

    it('[US-02/TC01] Avaliado tenta criar processo avaliativo | Permissão | CT01', async function () {
      const resposta = await como(avaliado).post('/processes', {
        titulo: 'Processo indevido',
        tempoMinutos: 60,
        notaMinima: 60,
        modoAprovacao: 'AUTOMATICO',
      });

      expect403(resposta, 'perfil');
    });

    it('[US-02/TC02] Avaliado tenta cadastrar pergunta | Permissão | CT01', async function () {
      const resposta = await como(avaliado).post('/questions', {
        enunciado: 'Pergunta indevida',
        tipo: 'ABERTA',
        peso: 10,
      });

      expect403(resposta, 'perfil');
    });

    it('[US-02/TC03] Avaliado tenta corrigir uma avaliação | Permissão | CT01', async function () {
      const resposta = await como(avaliado).put(`/answers/${UUID_INEXISTENTE}/grade`, {
        pontos: 5,
      });

      // 403 e não 404: o guard de perfil decide antes de o serviço procurar a
      // resposta. A negativa de permissão não pode revelar se o recurso existe.
      expect403(resposta, 'perfil');
    });
  });

  // ==========================================================================
  descrever('Funções de avaliado negadas ao avaliador (RN-02.2) @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-02/TC04] Avaliador tenta iniciar avaliação como candidato | Permissão | CT02', async function () {
      const resposta = await como(avaliador).post('/attempts', {
        processoId: UUID_INEXISTENTE,
      });

      expect403(resposta, 'perfil');
    });

    it('[US-02/TC05] Acesso a recurso de outro papel por chamada direta à API | Permissão | CT03', async function () {
      // CT03 — a restrição vale independentemente da interface. As rotas abaixo
      // cobrem os dois sentidos: avaliador em rota de candidato e avaliado em
      // rota de avaliador.
      const avaliado = await novoAvaliado();

      const chamadas = [
        { ator: avaliador, rotulo: 'avaliador em rota de candidato', executar: (a) => como(a).get('/attempts/available') },
        { ator: avaliador, rotulo: 'avaliador salvando resposta', executar: (a) => como(a).put('/answers', { tentativaId: UUID_INEXISTENTE, perguntaId: UUID_INEXISTENTE }) },
        { ator: avaliado, rotulo: 'avaliado listando perguntas', executar: (a) => como(a).get('/questions') },
        { ator: avaliado, rotulo: 'avaliado listando processos', executar: (a) => como(a).get('/processes') },
        { ator: avaliado, rotulo: 'avaliado criando usuário', executar: (a) => como(a).post('/users', { nome: 'x', email: 'x@avaliacao.test', senha: 'Senha@123', perfil: 'AVALIADO' }) },
      ];

      for (const { ator, rotulo, executar } of chamadas) {
        const resposta = await executar(ator);
        expect(resposta.status, `${rotulo}: esperado 403, veio ${resposta.status}`).to.equal(403);
        expect403(resposta, 'perfil');
      }
    });
  });

  // ==========================================================================
  descrever('Isolamento entre usuários do mesmo papel (CT04) @escrita', function () {
    it('[US-02/TC06] Avaliador tenta acessar processo de outro avaliador | Permissão | CT04', async function () {
      const dono = await novoAvaliador();
      const intruso = await novoAvaliador();
      const processo = await criarProcesso(dono);

      const resposta = await como(intruso).get(`/processes/${processo.id}`);

      // 403 de posse, não de perfil: o intruso tem o papel certo — o recurso é
      // que não é dele. Distinguir as duas naturezas importa; as duas devolvem
      // 403 com mensagens diferentes.
      expect403(resposta, 'posse', /Processo pertence a outro avaliador/);
    });
  });

  // ==========================================================================
  descrever('Padronização da resposta de erro (CT06) @escrita', function () {
    it('[US-02/TC08] Mensagem padronizada de permissão negada | Negativo | CT06', async function () {
      const avaliado = await novoAvaliado();

      // Toda negativa de permissão por perfil devolve a mesma mensagem, em
      // qualquer rota — é contrato com a interface.
      const rotas = [
        () => como(avaliado).post('/processes', {}),
        () => como(avaliado).post('/questions', {}),
        () => como(avaliado).get('/processes'),
      ];

      for (const chamar of rotas) {
        const corpo = expect403(await chamar(), 'perfil');
        expect(corpo.message).to.equal('Você não tem permissão para esta ação');
      }

      // O mesmo envelope vale para os demais status. Verificar aqui evita um
      // teste dedicado só para o formato do erro.
      const semToken = await anonimo().get('/processes');
      expectErroDeRegra(semToken, 401, 'Token de acesso não fornecido');

      const naoEncontrado = await como(await novoAvaliador()).get(
        `/processes/${UUID_INEXISTENTE}`
      );
      expectEnvelopeDeErro(naoEncontrado, 404);
    });
  });
});
