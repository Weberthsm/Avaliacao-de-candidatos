'use strict';

/**
 * US-29 — Acompanhar minhas avaliações
 *
 * Casos de Camada `API` e `Ambas`. O TC06 (estados na interface) é de Camada `Web`.
 *
 * Referência: wiki, US29-Minhas-Avaliacoes.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliado,
  montarProcessoPublicado,
  montarProvaEmAndamento,
  montarProvaEnviada,
  montarProvaCorrigida,
  iniciarTentativa,
  verCorrecao,
  corrigirAberta,
} = require('../../support/factories');
const { expectShape } = require('../../support/asserts');

/** Um processo, dois candidatos vinculados, apenas o primeiro iniciou. */
async function montarProcessoComDoisCandidatos() {
  const cenario = await montarProcessoPublicado({ candidatos: 2 });
  const [primeiro, segundo] = cenario.candidatos;
  const tentativaDoPrimeiro = await iniciarTentativa(primeiro, cenario.processo.id);
  return { ...cenario, primeiro, segundo, tentativaDoPrimeiro };
}

describe('US-29 — Acompanhar minhas avaliações', function () {
  // ==========================================================================
  descrever('GET /attempts/my — andamento (RN-29.1) @escrita', function () {
    it('[US-29/TC01] Ver o andamento das minhas avaliações | Positivo | CT01', async function () {
      // RN-29.1 — cada avaliação com a sua situação.
      const cenario = await montarProvaCorrigida({
        perguntas: [
          { tipo: 'FECHADA', peso: 50 },
          { tipo: 'ABERTA', peso: 50 },
        ],
        processo: { notaMinima: 60, modoAprovacao: 'AUTOMATICO' },
        acertar: true,
        pontosPorAberta: 40,
      });

      const minhas = await como(cenario.candidato).get('/attempts/my');

      expect(minhas.status).to.equal(200);
      const avaliacao = minhas.body.find((a) => a.id === cenario.tentativa.id);
      expect(avaliacao, 'a avaliação precisa constar na lista').to.exist;
      expectShape(avaliacao, {
        id: 'string',
        processoTitulo: 'string',
        status: 'string',
        situacao: 'string',
        abertasPendentes: 'number',
        finalizadoEm: 'string',
      });
      expect(avaliacao.processoTitulo).to.equal(cenario.processo.titulo);
      expect(avaliacao.status).to.equal('CORRIGIDA');
      expect(avaliacao.situacao, '90% com nota mínima 60 aprova').to.equal('Aprovado');
      expect(avaliacao.scoreTotal).to.equal(90);
    });

    it('[US-29/TC02] Avaliação com abertas pendentes consta como aguardando correção | Negativo | CT03', async function () {
      // RN-29.3 — o resultado só aparece depois da correção completa.
      const cenario = await montarProvaEnviada({
        perguntas: ['FECHADA', 'ABERTA', 'ABERTA'],
      });

      const minhas = await como(cenario.candidato).get('/attempts/my');
      const avaliacao = minhas.body.find((a) => a.id === cenario.tentativa.id);

      expect(avaliacao.status).to.equal('ENVIADA');
      expect(avaliacao.situacao).to.equal('Aguardando correção');
      expect(avaliacao.abertasPendentes).to.equal(2);
      expect(avaliacao.scoreTotal, 'sem total antes da correção completa').to.equal(null);
      expect(avaliacao.aprovado, 'sem decisão de aprovação').to.equal(null);
    });

    it('[US-29/TC04] Andamento atualizado após a conclusão da correção | Borda | CT04', async function () {
      // CT04 — a situação muda sem que o candidato faça nada.
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 50 },
          { tipo: 'ABERTA', peso: 50 },
        ],
        processo: { notaMinima: 60, modoAprovacao: 'AUTOMATICO' },
        acertar: true,
      });

      const antes = await como(cenario.candidato).get('/attempts/my');
      expect(
        antes.body.find((a) => a.id === cenario.tentativa.id).situacao
      ).to.equal('Aguardando correção');

      // O avaliador corrige; o candidato não faz nada.
      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const aberta = correcao.respostas.find((r) => r.tipo === 'ABERTA');
      await corrigirAberta(cenario.avaliador, aberta.respostaId, 45);

      const depois = await como(cenario.candidato).get('/attempts/my');
      const avaliacao = depois.body.find((a) => a.id === cenario.tentativa.id);

      expect(avaliacao.status).to.equal('CORRIGIDA');
      expect(avaliacao.situacao, '95% aprova com nota mínima 60').to.equal('Aprovado');
      expect(avaliacao.abertasPendentes).to.equal(0);
      expect(avaliacao.scoreTotal).to.equal(95);
    });

    it('[US-29/TC05] Candidato sem avaliações enviadas | Borda | CT05', async function () {
      // CT05 — listagem vazia, e não erro.
      const semAvaliacoes = await novoAvaliado();

      const minhas = await como(semAvaliacoes).get('/attempts/my');

      expect(minhas.status, 'lista vazia não é erro').to.equal(200);
      expect(minhas.body).to.be.an('array').that.is.empty;

      // Uma avaliação apenas iniciada já aparece, com a situação correspondente.
      const emAndamento = await montarProvaEmAndamento();
      const comAndamento = await como(emAndamento.candidato).get('/attempts/my');
      expect(comAndamento.body).to.have.lengthOf(1);
      expect(comAndamento.body[0].situacao).to.equal('Em andamento');
      expect(comAndamento.body[0].finalizadoEm).to.equal(null);
    });
  });

  // ==========================================================================
  descrever('Isolamento entre candidatos (RN-29.2) @escrita', function () {
    it('[US-29/TC03] Não ver avaliações de outros candidatos | Permissão | CT02', async function () {
      const cenario = await montarProcessoComDoisCandidatos();

      const doPrimeiro = await como(cenario.primeiro).get('/attempts/my');
      const doSegundo = await como(cenario.segundo).get('/attempts/my');

      expect(doPrimeiro.body).to.have.lengthOf(1);
      expect(doPrimeiro.body[0].id).to.equal(cenario.tentativaDoPrimeiro.id);

      expect(
        doSegundo.body.map((a) => a.id),
        'a avaliação de um candidato não pode aparecer para o outro'
      ).to.not.include(cenario.tentativaDoPrimeiro.id);
      expect(doSegundo.body).to.have.lengthOf(0);
    });
  });
});
