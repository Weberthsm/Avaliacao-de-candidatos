'use strict';

/**
 * US-17 — Revisar respostas antes do envio
 *
 * Casos de Camada `API` e `Ambas`. O TC04 (exibição para revisão) é de Camada `Web`.
 *
 * Referência: wiki, US17-Revisar-Respostas.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  montarProvaEmAndamento,
  montarProvaEnviada,
  salvarResposta,
} = require('../../support/factories');
const { expectErroDeRegra } = require('../../support/asserts');
const sql = require('../../ambiente/sql');

describe('US-17 — Revisar respostas antes do envio', function () {
  // ==========================================================================
  descrever('PUT /answers — alteração antes do envio @escrita', function () {
    it('[US-17/TC01] Alterar uma resposta antes do envio | Positivo | CT01', async function () {
      // RN-17.1 — livre alteração enquanto não enviou.
      const cenario = await montarProvaEmAndamento({ perguntas: ['ABERTA'] });
      const perguntaId = cenario.perguntas[0].id;

      await salvarResposta(cenario.candidato, {
        tentativaId: cenario.tentativa.id,
        perguntaId,
        textoResposta: 'Primeira redação da resposta.',
      });

      const revisao = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId,
        textoResposta: 'Redação revisada, mais completa.',
      });

      expect(revisao.status).to.equal(200);

      const detalhe = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      expect(detalhe.body.questoes[0].respostaAtual.textoResposta).to.equal(
        'Redação revisada, mais completa.'
      );
    });

    it('[US-17/TC02] Nova resposta substitui integralmente a anterior | Borda | CT02 @db', async function () {
      // RN-17.2 — substituição, não acúmulo. Vale também ao trocar a alternativa
      // de uma questão fechada.
      const cenario = await montarProvaEmAndamento({ perguntas: ['FECHADA'] });
      const detalhe = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      const questao = detalhe.body.questoes[0];

      await salvarResposta(cenario.candidato, {
        tentativaId: cenario.tentativa.id,
        perguntaId: questao.perguntaId,
        alternativaId: questao.alternativas[0].id,
      });
      await salvarResposta(cenario.candidato, {
        tentativaId: cenario.tentativa.id,
        perguntaId: questao.perguntaId,
        alternativaId: questao.alternativas[2].id,
      });

      const depois = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      expect(
        depois.body.questoes[0].respostaAtual.alternativaId,
        'apenas a escolha mais recente vale'
      ).to.equal(questao.alternativas[2].id);

      const total = await sql.escalar(
        'SELECT count(*)::int FROM respostas WHERE tentativa_id = $1 AND pergunta_id = $2',
        [cenario.tentativa.id, questao.perguntaId]
      );
      expect(total, 'a alteração substitui o registro, não acrescenta outro').to.equal(1);
    });
  });

  // ==========================================================================
  descrever('PUT /answers — bloqueio após o envio (CT03) @escrita', function () {
    it('[US-17/TC03] Alterar resposta após o envio da avaliação | Negativo | CT03', async function () {
      // RN-17.3 — depois do envio, nada muda.
      const cenario = await montarProvaEnviada({ perguntas: ['ABERTA'] });

      // O que foi respondido antes do envio permanece registrado.
      const antes = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      const textoOriginal = antes.body.questoes[0].respostaAtual.textoResposta;
      expect(textoOriginal).to.be.a('string').and.not.empty;

      const alteracao = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: cenario.perguntas[0].id,
        textoResposta: 'Tentativa de alteração depois do envio.',
      });

      expectErroDeRegra(alteracao, 400, 'A avaliação já foi finalizada');

      const depois = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      expect(
        depois.body.questoes[0].respostaAtual.textoResposta,
        'a resposta original precisa permanecer intacta'
      ).to.equal(textoOriginal);
    });
  });
});
