'use strict';

/**
 * US-10 — Adicionar candidatos ao processo
 *
 * Casos de Camada `API` e `Ambas`. O TC08 (mensagem na interface) é de Camada `Web`.
 *
 * Atenção ao nome do campo: a wiki documenta `{"candidatos": [...]}`, mas o DTO
 * espera `candidatoIds`. Com `forbidNonWhitelisted` ativo, o nome documentado é
 * rejeitado com 400. Ver ACHADOS.md.
 *
 * Referência: wiki, US10-Adicionar-Candidatos.md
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
  publicarProcesso,
  montarProcessoPublicado,
} = require('../../support/factories');
const { expectErroDeRegra, expect403 } = require('../../support/asserts');

describe('US-10 — Adicionar candidatos ao processo', function () {
  // ==========================================================================
  descrever('POST /processes/:id/candidates — vínculo @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-10/TC01] Adicionar avaliado como candidato do processo | Positivo | CT01', async function () {
      const processo = await criarProcesso(avaliador);
      const candidato = await novoAvaliado();

      const vinculo = await como(avaliador).post(`/processes/${processo.id}/candidates`, {
        candidatoIds: [candidato.id],
      });

      expect(vinculo.status, `corpo: ${JSON.stringify(vinculo.body)}`).to.equal(201);

      const vinculados = await como(avaliador).get(`/processes/${processo.id}/candidates`);
      expect(vinculados.status).to.equal(200);
      expect(vinculados.body.map((c) => c.candidatoId)).to.include(candidato.id);

      const detalhe = await como(avaliador).get(`/processes/${processo.id}`);
      expect(detalhe.body.totalCandidatos).to.equal(1);
    });

    it('[US-10/TC02] Adicionar usuário com papel de avaliador | Negativo | CT01', async function () {
      // RN-10.1 — apenas usuários com papel de avaliado podem ser candidatos.
      const processo = await criarProcesso(avaliador);
      const outroAvaliador = await novoAvaliador();

      const vinculo = await como(avaliador).post(`/processes/${processo.id}/candidates`, {
        candidatoIds: [outroAvaliador.id],
      });

      expectErroDeRegra(
        vinculo,
        400,
        'Apenas usuários avaliados podem ser adicionados como candidatos'
      );

      const vinculados = await como(avaliador).get(`/processes/${processo.id}/candidates`);
      expect(vinculados.body, 'nada pode ter sido vinculado').to.have.lengthOf(0);
    });

    it('[US-10/TC03] Adicionar o mesmo candidato duas vezes | Negativo | CT02', async function () {
      // RN-10.2 — sem duplicidade no mesmo processo.
      const processo = await criarProcesso(avaliador);
      const candidato = await novoAvaliado();

      await vincularCandidatos(avaliador, processo.id, candidato);

      const repetido = await como(avaliador).post(`/processes/${processo.id}/candidates`, {
        candidatoIds: [candidato.id],
      });

      expectErroDeRegra(repetido, 400, 'Candidato já adicionado a este processo');

      const vinculados = await como(avaliador).get(`/processes/${processo.id}/candidates`);
      expect(vinculados.body, 'o candidato continua vinculado uma única vez')
        .to.have.lengthOf(1);
    });

    it('[US-10/TC04] Candidato já vinculado não é oferecido na seleção | Borda | CT03', async function () {
      // RN-10.4. Assim como na US-09, a API não expõe uma rota de "candidatos
      // disponíveis": a interface monta essa lista subtraindo de
      // GET /users?perfil=AVALIADO os que já constam em
      // GET /processes/:id/candidates.
      //
      // O que cabe verificar aqui é que o dado dessa subtração existe e é
      // confiável.
      const processo = await criarProcesso(avaliador);
      const vinculado = await novoAvaliado();
      const disponivel = await novoAvaliado();

      await vincularCandidatos(avaliador, processo.id, vinculado);

      const avaliados = await como(avaliador).get('/users?perfil=AVALIADO');
      expect(avaliados.status).to.equal(200);
      avaliados.body.forEach((u) =>
        expect(u.perfil, 'o filtro por perfil precisa ser respeitado').to.equal('AVALIADO')
      );

      const jaNoProcesso = await como(avaliador).get(`/processes/${processo.id}/candidates`);
      const idsVinculados = jaNoProcesso.body.map((c) => c.candidatoId);

      const paraSelecionar = avaliados.body
        .map((u) => u.id)
        .filter((id) => !idsVinculados.includes(id));

      expect(idsVinculados).to.include(vinculado.id);
      expect(paraSelecionar, 'o já vinculado sai da seleção').to.not.include(vinculado.id);
      expect(paraSelecionar, 'o ainda não vinculado permanece').to.include(disponivel.id);
    });

    it('[US-10/TC05] Listar candidatos vinculados ao processo | Positivo | CT04', async function () {
      const processo = await criarProcesso(avaliador);
      const primeiro = await novoAvaliado();
      const segundo = await novoAvaliado();

      await vincularCandidatos(avaliador, processo.id, [primeiro, segundo]);

      const vinculados = await como(avaliador).get(`/processes/${processo.id}/candidates`);

      expect(vinculados.status).to.equal(200);
      expect(vinculados.body).to.have.lengthOf(2);
      expect(vinculados.body.map((c) => c.candidatoId)).to.have.members([
        primeiro.id,
        segundo.id,
      ]);
      // A listagem identifica o candidato sem exigir uma segunda consulta.
      vinculados.body.forEach((c) => {
        expect(c).to.have.property('nome').that.is.a('string');
        expect(c).to.have.property('email').that.is.a('string');
      });
    });
  });

  // ==========================================================================
  descrever('Restrição de acesso ao processo (CT05, CT06) @escrita', function () {
    it('[US-10/TC06] Avaliado não vinculado não enxerga o processo | Permissão | CT05', async function () {
      // RN-10.3 — só quem está vinculado enxerga e responde.
      const cenario = await montarProcessoPublicado();
      const estranho = await novoAvaliado();

      const disponiveisDoEstranho = await como(estranho).get('/attempts/available');
      expect(disponiveisDoEstranho.status).to.equal(200);
      expect(
        disponiveisDoEstranho.body.map((a) => a.processoId),
        'processo não pode aparecer para quem não foi vinculado'
      ).to.not.include(cenario.processo.id);

      // E o candidato vinculado enxerga normalmente.
      const disponiveisDoCandidato = await como(cenario.candidato).get('/attempts/available');
      expect(disponiveisDoCandidato.body.map((a) => a.processoId)).to.include(
        cenario.processo.id
      );
    });

    it('[US-10/TC07] Outro avaliador tenta gerenciar os candidatos do processo | Permissão | CT06', async function () {
      // CT06 — a gestão de candidatos é do avaliador responsável.
      const dono = await novoAvaliador();
      const intruso = await novoAvaliador();
      const processo = await criarProcesso(dono);
      const candidato = await novoAvaliado();

      const adicao = await como(intruso).post(`/processes/${processo.id}/candidates`, {
        candidatoIds: [candidato.id],
      });
      expect403(adicao, 'posse', /Processo pertence a outro avaliador/);

      const listagem = await como(intruso).get(`/processes/${processo.id}/candidates`);
      expect403(listagem, 'posse', /Processo pertence a outro avaliador/);

      // Nada foi vinculado.
      const doDono = await como(dono).get(`/processes/${processo.id}/candidates`);
      expect(doDono.body).to.have.lengthOf(0);
    });
  });
});
