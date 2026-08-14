'use strict';

/**
 * US-11 — Publicar processo
 *
 * Casos de Camada `API` e `Ambas`. O TC09 (mensagens na interface) é de Camada `Web`.
 *
 * Referência: wiki, US11-Publicar-Processo.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliador,
  novoAvaliado,
  criarProcesso,
  criarPerguntaAberta,
  vincularPerguntas,
  vincularCandidatos,
  montarProcessoPublicado,
} = require('../../support/factories');
const { expectErroDeRegra, expect403 } = require('../../support/asserts');
const { emDias } = require('../../support/dados');

/** Processo em rascunho com pergunta e candidato — pronto para publicar. */
async function processoCompleto(avaliador, dadosDoProcesso) {
  const processo = await criarProcesso(avaliador, dadosDoProcesso);
  const pergunta = await criarPerguntaAberta(avaliador);
  const candidato = await novoAvaliado();
  await vincularPerguntas(avaliador, processo.id, pergunta);
  await vincularCandidatos(avaliador, processo.id, candidato);
  return { processo, pergunta, candidato };
}

describe('US-11 — Publicar processo', function () {
  // ==========================================================================
  descrever('PATCH /processes/:id/publish — publicação @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-11/TC01] Publicar processo com pergunta e candidato | Positivo | CT03', async function () {
      // RN-11.1 — pré-requisitos atendidos. RN-11.2 — passa a ficar ativo.
      const { processo } = await processoCompleto(avaliador);
      expect(processo.status).to.equal('RASCUNHO');

      const publicacao = await como(avaliador).patch(`/processes/${processo.id}/publish`);

      expect(publicacao.status, `corpo: ${JSON.stringify(publicacao.body)}`).to.equal(200);
      expect(publicacao.body.status).to.equal('ATIVO');

      const detalhe = await como(avaliador).get(`/processes/${processo.id}`);
      expect(detalhe.body.status).to.equal('ATIVO');
    });

    it('[US-11/TC02] Publicar processo sem perguntas | Negativo | CT01', async function () {
      const processo = await criarProcesso(avaliador);
      const candidato = await novoAvaliado();
      await vincularCandidatos(avaliador, processo.id, candidato);

      const publicacao = await como(avaliador).patch(`/processes/${processo.id}/publish`);

      expectErroDeRegra(publicacao, 400, 'Adicione ao menos uma pergunta antes de publicar');

      const detalhe = await como(avaliador).get(`/processes/${processo.id}`);
      expect(detalhe.body.status).to.equal('RASCUNHO');
    });

    it('[US-11/TC03] Publicar processo sem candidatos | Negativo | CT02', async function () {
      const processo = await criarProcesso(avaliador);
      const pergunta = await criarPerguntaAberta(avaliador);
      await vincularPerguntas(avaliador, processo.id, pergunta);

      const publicacao = await como(avaliador).patch(`/processes/${processo.id}/publish`);

      expectErroDeRegra(publicacao, 400, 'Adicione ao menos um candidato antes de publicar');

      const detalhe = await como(avaliador).get(`/processes/${processo.id}`);
      expect(detalhe.body.status).to.equal('RASCUNHO');
    });

    it('[US-11/TC07] Publicar processo que já está ativo | Negativo | CT05', async function () {
      // CT05 — "Impedir a publicação de processo que já está ativo".
      //
      // A aplicação não verifica o status atual em `publish`: republicar um
      // processo ativo responde 200 e regrava ATIVO. A asserção segue o
      // requisito e por isso FALHA — ver ACHADOS.md.
      const { processo } = await processoCompleto(avaliador);

      const primeira = await como(avaliador).patch(`/processes/${processo.id}/publish`);
      expect(primeira.status).to.equal(200);
      expect(primeira.body.status).to.equal('ATIVO');

      const segunda = await como(avaliador).patch(`/processes/${processo.id}/publish`);

      expect(
        segunda.status,
        'republicar um processo já ativo deveria ser impedido, e não responder 200'
      ).to.not.equal(200);
    });
  });

  // ==========================================================================
  descrever('Disponibilidade para o candidato (CT03, CT04) @escrita', function () {
    it('[US-11/TC04] Processo publicado fica ativo para os candidatos | Positivo | CT03', async function () {
      const avaliador = await novoAvaliador();
      const { processo, candidato } = await processoCompleto(avaliador);

      // Antes da publicação, o processo em rascunho não chega ao candidato.
      const antes = await como(candidato).get('/attempts/available');
      expect(antes.status).to.equal(200);
      expect(
        antes.body.map((a) => a.processoId),
        'processo em rascunho não pode aparecer'
      ).to.not.include(processo.id);

      await como(avaliador).patch(`/processes/${processo.id}/publish`);

      const depois = await como(candidato).get('/attempts/available');
      const disponivel = depois.body.find((a) => a.processoId === processo.id);
      expect(disponivel, 'após publicar, o processo aparece para o candidato').to.exist;
      expect(disponivel).to.include({ titulo: processo.titulo });
      expect(disponivel.totalPerguntas).to.equal(1);
    });

    it('[US-11/TC05] Processo com data de início futura não fica disponível | Borda | CT04', async function () {
      // RN-11.3 — havendo data de início, o processo só abre a partir dela.
      const avaliador = await novoAvaliador();
      const { processo, candidato } = await processoCompleto(avaliador, {
        dataInicio: emDias(7),
        dataFim: emDias(14),
      });

      const publicacao = await como(avaliador).patch(`/processes/${processo.id}/publish`);
      expect(publicacao.status).to.equal(200);
      expect(publicacao.body.status, 'a publicação em si é permitida').to.equal('ATIVO');

      const disponiveis = await como(candidato).get('/attempts/available');
      expect(
        disponiveis.body.map((a) => a.processoId),
        'antes da data de início o processo não fica disponível'
      ).to.not.include(processo.id);
    });

    it('[US-11/TC06] Processo disponível a partir da data de início | Borda | CT04', async function () {
      const avaliador = await novoAvaliador();
      const { processo, candidato } = await processoCompleto(avaliador, {
        dataInicio: emDias(-1),
        dataFim: emDias(7),
      });

      await como(avaliador).patch(`/processes/${processo.id}/publish`);

      const disponiveis = await como(candidato).get('/attempts/available');
      expect(
        disponiveis.body.map((a) => a.processoId),
        'dentro da janela o processo fica disponível'
      ).to.include(processo.id);
    });
  });

  // ==========================================================================
  descrever('Restrição ao avaliador responsável (CT06) @escrita', function () {
    it('[US-11/TC08] Outro avaliador tenta publicar o processo | Permissão | CT06', async function () {
      const dono = await novoAvaliador();
      const intruso = await novoAvaliador();
      const { processo } = await processoCompleto(dono);

      const publicacao = await como(intruso).patch(`/processes/${processo.id}/publish`);

      expect403(publicacao, 'posse', /Processo pertence a outro avaliador/);

      const detalhe = await como(dono).get(`/processes/${processo.id}`);
      expect(detalhe.body.status, 'o processo continua em rascunho').to.equal('RASCUNHO');
    });
  });
});
