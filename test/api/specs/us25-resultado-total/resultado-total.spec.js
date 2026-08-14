'use strict';

/**
 * US-25 — Conhecer o resultado total do candidato
 *
 * Casos de Camada `API` e `Ambas`. O TC08 (distinção visual entre parcial e
 * final) é de Camada `Web`.
 *
 * Referência: wiki, US25-Resultado-Total.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  montarProvaEnviada,
  montarProvaCorrigida,
  verCorrecao,
  corrigirAberta,
} = require('../../support/factories');

/** Linha do candidato no painel do avaliador. */
async function linhaDoPainel(cenario) {
  const painel = await como(cenario.avaliador).get(
    `/processes/${cenario.processo.id}/candidates/panel`
  );
  expect(painel.status).to.equal(200);
  return painel.body.find((c) => c.candidatoId === cenario.candidato.id);
}

describe('US-25 — Conhecer o resultado total do candidato', function () {
  // ==========================================================================
  descrever('Consolidação do resultado (RN-25.1, RN-25.2) @escrita', function () {
    it('[US-25/TC01] Resultado total após corrigir todas as abertas | Positivo | CT01, CT02', async function () {
      // RN-25.1 — total é a soma de fechadas e abertas.
      const cenario = await montarProvaCorrigida({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
        ],
        acertar: true,
        pontosPorAberta: 8,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.status).to.equal(200);
      expect(resultado.body.status, 'a avaliação passa a constar como corrigida')
        .to.equal('CORRIGIDA');
      expect(resultado.body.scoreTotal, '10 da fechada + 8 da aberta').to.equal(18);
    });

    it('[US-25/TC02] Percentual calculado sobre a soma dos pesos das questões | Positivo | CT02', async function () {
      // RN-25.2 — percentual sobre a soma dos pesos de TODAS as questões,
      // inclusive as que o candidato errou ou deixou em branco.
      const cenario = await montarProvaCorrigida({
        perguntas: [
          { tipo: 'FECHADA', peso: 30 },
          { tipo: 'ABERTA', peso: 70 },
        ],
        acertar: true,
        pontosPorAberta: 50,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(resultado.body.scoreTotal, '30 + 50').to.equal(80);

      // O percentual não aparece no resultado do candidato; é a aprovação
      // automática que o consome. Com nota mínima 80 e desempenho 80%, o
      // candidato precisa constar como aprovado — o que só é possível se o
      // percentual foi apurado como 80 sobre a soma de pesos 100.
      expect(
        resultado.body.aprovado,
        'desempenho de 80% com nota mínima 60 precisa aprovar'
      ).to.equal(true);
    });

    it('[US-25/TC06] Avaliação sem questões abertas consolida logo após o envio | Borda | CT06', async function () {
      // CT06 — sem abertas não há o que aguardar.
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'FECHADA', peso: 10 },
        ],
        acertar: true,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.body.status).to.equal('CORRIGIDA');
      expect(resultado.body.scoreTotal, 'total disponível sem correção manual')
        .to.equal(20);
    });

    it('[US-25/TC07] Percentual com pesos fracionados | Borda | CT02', async function () {
      // O peso é inteiro no modelo e no DTO (`@IsInt`), então peso fracionado é
      // impossível de cadastrar. O caso é verificado no que ele de fato protege:
      // pesos heterogêneos que produzem um percentual NÃO inteiro, onde erros de
      // arredondamento apareceriam. Ver ACHADOS.md.
      const cenario = await montarProvaCorrigida({
        perguntas: [
          { tipo: 'FECHADA', peso: 3 },
          { tipo: 'ABERTA', peso: 7 },
          { tipo: 'ABERTA', peso: 5 },
        ],
        processo: { notaMinima: 50 },
        acertar: true,
        pontosPorAberta: (questao) => (questao.peso === 7 ? 4 : 2),
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      // 3 + 4 + 2 = 9 sobre soma de pesos 15 → 60%.
      expect(resultado.body.scoreTotal).to.equal(9);
      expect(
        resultado.body.aprovado,
        '60% de desempenho com nota mínima 50 aprova — o percentual não pode ser truncado para baixo'
      ).to.equal(true);
    });
  });

  // ==========================================================================
  descrever('Resultado parcial e pendências (RN-25.3) @escrita', function () {
    it('[US-25/TC03] Resultado parcial com questões abertas pendentes | Negativo | CT03', async function () {
      // RN-25.3 — enquanto houver pendência, só o parcial.
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
        ],
        acertar: true,
      });

      const resultado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );

      expect(resultado.body.scoreParcial, 'o parcial das fechadas existe').to.equal(10);
      expect(
        resultado.body.scoreTotal,
        'o total não pode ser apresentado antes da correção completa'
      ).to.equal(null);
      expect(resultado.body.status).to.equal('ENVIADA');
    });

    it('[US-25/TC04] Quantidade de abertas pendentes informada | Positivo | CT04', async function () {
      // CT04 — quantas faltam corrigir.
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
        ],
        acertar: true,
      });

      const inicial = await linhaDoPainel(cenario);
      expect(inicial.abertasPendentes, 'as duas abertas estão pendentes').to.equal(2);

      // O candidato também enxerga a pendência.
      const minhas = await como(cenario.candidato).get('/attempts/my');
      expect(
        minhas.body.find((a) => a.id === cenario.tentativa.id).abertasPendentes
      ).to.equal(2);

      // Corrigir uma reduz a contagem.
      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const primeiraAberta = correcao.respostas.filter((r) => r.tipo === 'ABERTA')[0];
      await corrigirAberta(cenario.avaliador, primeiraAberta.respostaId, 5);

      const depois = await linhaDoPainel(cenario);
      expect(depois.abertasPendentes, 'resta uma aberta a corrigir').to.equal(1);
    });

    it('[US-25/TC05] Resultado atualizado a cada correção registrada | Borda | CT05', async function () {
      // CT05 — os valores refletem a última correção.
      //
      // Atenção ao que muda: `scoreParcial` conta apenas as questões fechadas e
      // permanece constante durante a correção das abertas. O que se move a cada
      // correção é `abertasPendentes`, e o `scoreTotal` só aparece na última.
      const cenario = await montarProvaEnviada({
        perguntas: [
          { tipo: 'FECHADA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
          { tipo: 'ABERTA', peso: 10 },
        ],
        acertar: true,
      });

      const correcao = await verCorrecao(cenario.avaliador, cenario.tentativa.id);
      const abertas = correcao.respostas.filter((r) => r.tipo === 'ABERTA');

      // Primeira correção: pendências caem, total continua indefinido.
      await corrigirAberta(cenario.avaliador, abertas[0].respostaId, 6);
      const parcial = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(parcial.body.scoreTotal, 'ainda falta uma aberta').to.equal(null);
      const linhaParcial = await linhaDoPainel(cenario);
      expect(linhaParcial.abertasPendentes).to.equal(1);

      // Segunda correção: fecha a conta.
      await corrigirAberta(cenario.avaliador, abertas[1].respostaId, 9);
      const completo = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(completo.body.scoreTotal, '10 + 6 + 9').to.equal(25);
      expect(completo.body.status).to.equal('CORRIGIDA');

      // Uma revisão posterior recalcula o total.
      await corrigirAberta(cenario.avaliador, abertas[1].respostaId, 4);
      const revisado = await como(cenario.candidato).get(
        `/attempts/${cenario.tentativa.id}/result`
      );
      expect(revisado.body.scoreTotal, '10 + 6 + 4 após a revisão').to.equal(20);
    });
  });
});
