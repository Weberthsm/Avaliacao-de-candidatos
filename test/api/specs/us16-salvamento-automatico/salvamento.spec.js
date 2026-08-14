'use strict';

/**
 * US-16 — Salvamento automático das respostas
 *
 * Casos de Camada `API` e `Ambas`. Os TC02, TC05 e TC07 são de Camada `Web` —
 * dizem respeito à confirmação visual, ao aviso de falha de rede e ao disparo
 * automático sem ação do usuário, que só existem na interface.
 *
 * Do lado da API, o que sustenta a US é o `PUT /answers` ser idempotente por
 * questão: cada chamada substitui a anterior, sem gerar duplicata.
 *
 * Referência: wiki, US16-Salvamento-Automatico.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  montarProvaEmAndamento,
  salvarResposta,
} = require('../../support/factories');
const { expectErroDeRegra } = require('../../support/asserts');
const sql = require('../../ambiente/sql');

const UUID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';

describe('US-16 — Salvamento automático das respostas', function () {
  // ==========================================================================
  descrever('PUT /answers — persistência e idempotência @escrita', function () {
    it('[US-16/TC01] Resposta salva automaticamente ao ser fornecida | Positivo | CT01', async function () {
      // RN-16.1 — a resposta é persistida na própria chamada, sem passo de
      // "salvar" separado. RN-16.2 — a confirmação vem no corpo da resposta.
      const cenario = await montarProvaEmAndamento({ perguntas: ['ABERTA'] });
      const texto = 'Resposta gravada durante a digitação.';

      const resposta = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: cenario.perguntas[0].id,
        textoResposta: texto,
      });

      expect(resposta.status).to.equal(200);
      expect(resposta.body).to.have.property('mensagem', 'Resposta salva');
      expect(resposta.body, 'a confirmação traz o instante da gravação')
        .to.have.property('salvoEm');

      // Uma consulta independente confirma que já está gravado.
      const detalhe = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      expect(detalhe.body.questoes[0].respostaAtual.textoResposta).to.equal(texto);
    });

    it('[US-16/TC03] Respostas preservadas ao retomar a avaliação | Positivo | CT03', async function () {
      // RN-16.3 — interromper e voltar não perde o que foi respondido.
      const cenario = await montarProvaEmAndamento({ perguntas: ['ABERTA', 'FECHADA'] });
      const detalheInicial = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}`
      );
      const aberta = detalheInicial.body.questoes.find((q) => q.tipo === 'ABERTA');
      const fechada = detalheInicial.body.questoes.find((q) => q.tipo === 'FECHADA');
      const texto = 'Resposta dada antes da queda de conexão.';
      const escolhida = fechada.alternativas[0];

      await salvarResposta(cenario.candidato, {
        tentativaId: cenario.tentativa.id,
        perguntaId: aberta.perguntaId,
        textoResposta: texto,
      });
      await salvarResposta(cenario.candidato, {
        tentativaId: cenario.tentativa.id,
        perguntaId: fechada.perguntaId,
        alternativaId: escolhida.id,
      });

      // A retomada é uma nova consulta ao detalhe, como faria o candidato ao
      // reabrir a prova.
      const retomada = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);

      expect(retomada.body.status).to.equal('EM_ANDAMENTO');
      const abertaRetomada = retomada.body.questoes.find(
        (q) => q.perguntaId === aberta.perguntaId
      );
      const fechadaRetomada = retomada.body.questoes.find(
        (q) => q.perguntaId === fechada.perguntaId
      );
      expect(abertaRetomada.respostaAtual.textoResposta).to.equal(texto);
      expect(fechadaRetomada.respostaAtual.alternativaId).to.equal(escolhida.id);
    });

    it('[US-16/TC04] Alterações sucessivas mantêm apenas a última resposta | Borda | CT04 @db', async function () {
      // CT04 — sem duplicidade para a mesma questão.
      const cenario = await montarProvaEmAndamento({ perguntas: ['ABERTA'] });
      const perguntaId = cenario.perguntas[0].id;

      const versoes = ['Primeira versão', 'Segunda versão', 'Terceira e última versão'];
      for (const texto of versoes) {
        await salvarResposta(cenario.candidato, {
          tentativaId: cenario.tentativa.id,
          perguntaId,
          textoResposta: texto,
        });
      }

      const detalhe = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      expect(detalhe.body.questoes[0].respostaAtual.textoResposta).to.equal(
        versoes[versoes.length - 1]
      );

      // Pela API só se enxerga uma resposta por questão; é no banco que a
      // ausência de duplicata pode ser comprovada.
      const total = await sql.escalar(
        'SELECT count(*)::int FROM respostas WHERE tentativa_id = $1 AND pergunta_id = $2',
        [cenario.tentativa.id, perguntaId]
      );
      expect(total, 'três salvamentos não podem gerar três registros').to.equal(1);
    });

    it('[US-16/TC06] Respostas anteriores íntegras após falha de salvamento | Borda | CT06', async function () {
      // CT06. Uma falha de rede não é reproduzível em caixa-preta, então o
      // cenário verificado é o equivalente observável: um salvamento REJEITADO
      // pela aplicação não pode corromper nem apagar o que já estava gravado.
      const cenario = await montarProvaEmAndamento({ perguntas: ['ABERTA', 'FECHADA'] });
      const detalhe = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      const aberta = detalhe.body.questoes.find((q) => q.tipo === 'ABERTA');
      const fechada = detalhe.body.questoes.find((q) => q.tipo === 'FECHADA');

      const textoBom = 'Resposta válida, gravada antes da falha.';
      await salvarResposta(cenario.candidato, {
        tentativaId: cenario.tentativa.id,
        perguntaId: aberta.perguntaId,
        textoResposta: textoBom,
      });

      // Salvamento inválido: alternativa que não pertence à pergunta.
      const falha = await como(cenario.candidato).put('/answers', {
        tentativaId: cenario.tentativa.id,
        perguntaId: fechada.perguntaId,
        alternativaId: UUID_INEXISTENTE,
      });
      expectErroDeRegra(falha, 400, 'Alternativa inválida para esta pergunta');

      // O que já estava salvo permanece, e a questão que falhou continua vazia.
      const depois = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      const abertaDepois = depois.body.questoes.find(
        (q) => q.perguntaId === aberta.perguntaId
      );
      const fechadaDepois = depois.body.questoes.find(
        (q) => q.perguntaId === fechada.perguntaId
      );

      expect(abertaDepois.respostaAtual.textoResposta, 'resposta anterior intacta').to.equal(
        textoBom
      );
      expect(
        fechadaDepois.respostaAtual,
        'a resposta rejeitada não pode ter sido gravada pela metade'
      ).to.equal(undefined);

      // E o salvamento seguinte, válido, funciona normalmente.
      await salvarResposta(cenario.candidato, {
        tentativaId: cenario.tentativa.id,
        perguntaId: fechada.perguntaId,
        alternativaId: fechada.alternativas[0].id,
      });
      const final = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      expect(
        final.body.questoes.find((q) => q.perguntaId === fechada.perguntaId).respostaAtual
          .alternativaId
      ).to.equal(fechada.alternativas[0].id);
    });
  });
});
