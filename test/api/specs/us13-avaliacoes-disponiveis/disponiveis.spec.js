'use strict';

/**
 * US-13 — Visualizar avaliações disponíveis
 *
 * Casos de Camada `API` e `Ambas`. O TC08 (situação exibida na interface) é de
 * Camada `Web`.
 *
 * Referência: wiki, US13-Avaliacoes-Disponiveis.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliado,
  montarProcessoPublicado,
  montarProvaEmAndamento,
  montarProvaEnviada,
} = require('../../support/factories');
const { expectShape } = require('../../support/asserts');
const { emDias } = require('../../support/dados');

describe('US-13 — Visualizar avaliações disponíveis', function () {
  // ==========================================================================
  descrever('GET /attempts/available — o que aparece @escrita', function () {
    it('[US-13/TC01] Ver avaliação de processo ativo ao qual estou vinculado | Positivo | CT01', async function () {
      // RN-13.1 — processos ativos aos quais o candidato foi vinculado.
      const cenario = await montarProcessoPublicado({ perguntas: ['ABERTA', 'FECHADA'] });

      const disponiveis = await como(cenario.candidato).get('/attempts/available');

      expect(disponiveis.status).to.equal(200);
      const avaliacao = disponiveis.body.find((a) => a.processoId === cenario.processo.id);
      expect(avaliacao, 'a avaliação precisa aparecer para o candidato vinculado').to.exist;
      expectShape(avaliacao, {
        processoId: 'string',
        titulo: 'string',
        tempoMinutos: 'number',
        totalPerguntas: 'number',
      });
      expect(avaliacao.titulo).to.equal(cenario.processo.titulo);
      expect(avaliacao.totalPerguntas).to.equal(2);
    });

    it('[US-13/TC02] Processo ao qual não estou vinculado não aparece | Permissão | CT01', async function () {
      const cenario = await montarProcessoPublicado();
      const estranho = await novoAvaliado();

      const disponiveis = await como(estranho).get('/attempts/available');

      expect(disponiveis.status).to.equal(200);
      expect(disponiveis.body.map((a) => a.processoId)).to.not.include(cenario.processo.id);
    });

    it('[US-13/TC03] Avaliação já enviada não aparece como disponível | Negativo | CT02', async function () {
      // RN-13.2 — o que já foi enviado não volta a ser oferecido.
      const cenario = await montarProvaEnviada();

      const disponiveis = await como(cenario.candidato).get('/attempts/available');

      expect(disponiveis.status).to.equal(200);
      expect(
        disponiveis.body.map((a) => a.processoId),
        'avaliação enviada não pode ser oferecida de novo'
      ).to.not.include(cenario.processo.id);
    });

    it('[US-13/TC04] Processo com data de término já passada | Borda | CT03', async function () {
      // RN-13.3 — fora da janela, não fica disponível.
      const cenario = await montarProcessoPublicado({
        processo: { dataInicio: emDias(-10), dataFim: emDias(-1) },
      });

      const disponiveis = await como(cenario.candidato).get('/attempts/available');

      expect(
        disponiveis.body.map((a) => a.processoId),
        'processo com término no passado não fica disponível'
      ).to.not.include(cenario.processo.id);
    });

    it('[US-13/TC05] Processo com data de início futura | Borda | CT03', async function () {
      const cenario = await montarProcessoPublicado({
        processo: { dataInicio: emDias(5), dataFim: emDias(10) },
      });

      const disponiveis = await como(cenario.candidato).get('/attempts/available');

      expect(
        disponiveis.body.map((a) => a.processoId),
        'processo com início no futuro ainda não fica disponível'
      ).to.not.include(cenario.processo.id);
    });

    it('[US-13/TC06] Avaliação iniciada e não enviada aparece como retomável | Positivo | CT04', async function () {
      // CT04 — o candidato consegue voltar à avaliação em andamento.
      //
      // `GET /attempts/available` lista o que ainda pode ser INICIADO, e por
      // isso exclui o que já foi iniciado. A retomada é observável em
      // `GET /attempts/my` e no detalhe da tentativa — é lá que o candidato
      // encontra o caminho de volta.
      const cenario = await montarProvaEmAndamento();

      const disponiveis = await como(cenario.candidato).get('/attempts/available');
      expect(
        disponiveis.body.map((a) => a.processoId),
        'já iniciada sai da lista de avaliações a iniciar'
      ).to.not.include(cenario.processo.id);

      const minhas = await como(cenario.candidato).get('/attempts/my');
      expect(minhas.status).to.equal(200);
      const emAndamento = minhas.body.find((a) => a.id === cenario.tentativa.id);
      expect(emAndamento, 'a avaliação iniciada precisa continuar acessível').to.exist;
      expect(emAndamento.status).to.equal('EM_ANDAMENTO');
      expect(emAndamento.situacao).to.equal('Em andamento');

      // E a retomada devolve a mesma tentativa, ainda em andamento.
      const retomada = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      expect(retomada.status).to.equal(200);
      expect(retomada.body.id).to.equal(cenario.tentativa.id);
      expect(retomada.body.status).to.equal('EM_ANDAMENTO');
    });

    it('[US-13/TC07] Candidato não vê avaliações de outros candidatos | Permissão | CT05', async function () {
      // CT05 — cada candidato enxerga apenas o que é seu.
      const cenario = await montarProcessoPublicado({ candidatos: 2 });
      const [primeiro, segundo] = cenario.candidatos;

      const doPrimeiro = await como(primeiro).get('/attempts/available');
      const doSegundo = await como(segundo).get('/attempts/available');

      // Os dois enxergam o processo — ambos foram vinculados.
      expect(doPrimeiro.body.map((a) => a.processoId)).to.include(cenario.processo.id);
      expect(doSegundo.body.map((a) => a.processoId)).to.include(cenario.processo.id);

      // Mas a lista de tentativas é individual.
      await como(primeiro).post('/attempts', { processoId: cenario.processo.id });

      const minhasDoPrimeiro = await como(primeiro).get('/attempts/my');
      const minhasDoSegundo = await como(segundo).get('/attempts/my');

      expect(minhasDoPrimeiro.body, 'quem iniciou tem a própria tentativa').to.have.lengthOf(1);
      expect(
        minhasDoSegundo.body,
        'a tentativa de um candidato não aparece para o outro'
      ).to.have.lengthOf(0);
    });
  });
});
