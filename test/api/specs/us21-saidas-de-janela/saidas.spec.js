'use strict';

/**
 * US-21 — Acompanhar saídas de janela do candidato
 *
 * Casos de Camada `API` e `Ambas`. O TC06 (captura do evento na tela) é de
 * Camada `Web`: quem detecta a saída é o navegador. A API recebe o registro já
 * detectado e o consolida.
 *
 * Referência: wiki, US21-Saidas-de-Janela.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  montarProvaEmAndamento,
  montarProvaEnviada,
  responderTudo,
  enviarTentativa,
} = require('../../support/factories');
const { expectErroDeRegra } = require('../../support/asserts');
const banco = require('../../support/banco');

describe('US-21 — Acompanhar saídas de janela do candidato', function () {
  // ==========================================================================
  descrever('POST /attempts/:id/tab-exit — registro @escrita', function () {
    it('[US-21/TC01] Saída da janela registrada com data e horário | Positivo | CT01 @db', async function () {
      // RN-21.1 — cada saída é registrada com data e horário.
      const cenario = await montarProvaEmAndamento();

      const registro = await como(cenario.candidato).post(
        `/attempts/${cenario.tentativa.id}/tab-exit`
      );

      expect(registro.status, `corpo: ${JSON.stringify(registro.body)}`).to.equal(201);
      expect(registro.body).to.have.property('totalSaidas', 1);

      // O horário não aparece na resposta; é no banco que a RN-21.1 se verifica.
      // A janela temporal é avaliada dentro do próprio banco — comparar com o
      // relógio do processo de teste erraria pelo offset do fuso, já que a
      // coluna não guarda o fuso e o Prisma grava em UTC (ver ACHADOS.md).
      expect(await banco.totalDeSaidas(cenario.tentativa.id)).to.equal(1);
      expect(
        await banco.saidasRegistradasAgora(cenario.tentativa.id, 60),
        'a saída precisa estar carimbada com o instante em que ocorreu'
      ).to.equal(1);
    });

    it('[US-21/TC02] Saídas fora da avaliação em andamento não são registradas | Borda | CT02 @db', async function () {
      // CT02 — só conta o que ocorre durante a prova.
      const cenario = await montarProvaEnviada();

      const registro = await como(cenario.candidato).post(
        `/attempts/${cenario.tentativa.id}/tab-exit`
      );

      expectErroDeRegra(registro, 400, 'A avaliação já foi finalizada');

      const total = await banco.totalDeSaidas(cenario.tentativa.id);
      expect(total, 'nada pode ser contabilizado depois do envio').to.equal(0);
    });

    it('[US-21/TC03] Tempo continua correndo durante a saída de janela | Borda | CT03', async function () {
      // RN-21.2 — sair da janela não pausa o cronômetro.
      const cenario = await montarProvaEmAndamento({ processo: { tempoMinutos: 60 } });

      const antes = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      const restanteAntes = antes.body.tempoRestanteSegundos;

      await como(cenario.candidato).post(`/attempts/${cenario.tentativa.id}/tab-exit`);
      // Espera curta para que o relógio do servidor avance de forma observável.
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await como(cenario.candidato).post(`/attempts/${cenario.tentativa.id}/tab-exit`);

      const depois = await como(cenario.candidato).get(`/attempts/${cenario.tentativa.id}`);
      const restanteDepois = depois.body.tempoRestanteSegundos;

      // Asserção relativa, com tolerância: o que importa é o tempo ter andado,
      // não um valor exato — o relógio é do servidor.
      expect(
        restanteDepois,
        'o tempo restante precisa ter diminuído, apesar das saídas'
      ).to.be.below(restanteAntes);
      const decorrido = restanteAntes - restanteDepois;
      expect(decorrido).to.be.at.least(2);
      expect(decorrido, 'nenhum salto inesperado no cronômetro').to.be.at.most(15);
    });

    it('[US-21/TC05] Múltiplas saídas contabilizadas corretamente | Borda | CT01, CT04 @db', async function () {
      const cenario = await montarProvaEmAndamento();

      for (let esperado = 1; esperado <= 3; esperado += 1) {
        const registro = await como(cenario.candidato).post(
          `/attempts/${cenario.tentativa.id}/tab-exit`
        );
        expect(registro.status).to.equal(201);
        expect(registro.body.totalSaidas, `saída número ${esperado}`).to.equal(esperado);
      }

      const total = await banco.totalDeSaidas(cenario.tentativa.id);
      expect(total, 'cada saída gera um registro próprio').to.equal(3);
    });
  });

  // ==========================================================================
  descrever('Acompanhamento pelo avaliador (CT04) @escrita', function () {
    it('[US-21/TC04] Total de saídas visível no acompanhamento | Positivo | CT04', async function () {
      // RN-21.3 — o total aparece no acompanhamento do avaliador.
      const cenario = await montarProvaEmAndamento({ perguntas: ['FECHADA'] });

      await como(cenario.candidato).post(`/attempts/${cenario.tentativa.id}/tab-exit`);
      await como(cenario.candidato).post(`/attempts/${cenario.tentativa.id}/tab-exit`);

      const painel = await como(cenario.avaliador).get(
        `/processes/${cenario.processo.id}/candidates/panel`
      );

      expect(painel.status).to.equal(200);
      const linha = painel.body.find((c) => c.candidatoId === cenario.candidato.id);
      expect(linha, 'o candidato precisa aparecer no painel').to.exist;
      expect(linha.totalSaidas, 'as duas saídas ficam visíveis ao avaliador').to.equal(2);

      // O total continua correto depois do envio da prova.
      await responderTudo(cenario.candidato, cenario.tentativa.id);
      await enviarTentativa(cenario.candidato, cenario.tentativa.id);

      const depoisDoEnvio = await como(cenario.avaliador).get(
        `/processes/${cenario.processo.id}/candidates/panel`
      );
      const linhaFinal = depoisDoEnvio.body.find((c) => c.candidatoId === cenario.candidato.id);
      expect(linhaFinal.totalSaidas, 'o histórico de saídas é preservado').to.equal(2);
    });
  });
});
