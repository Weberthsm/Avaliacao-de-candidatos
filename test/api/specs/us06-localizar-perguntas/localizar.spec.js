'use strict';

/**
 * US-06 — Localizar perguntas
 *
 * Casos de Camada `API` e `Ambas`. O TC09 (exibição na interface) é de Camada `Web`.
 *
 * Todo caso aqui usa um avaliador criado no próprio teste. Como a listagem já é
 * restrita ao dono (RN-06.1), o conjunto observado contém exatamente as
 * perguntas que o teste criou — o volume acumulado no banco não interfere, e a
 * carga de perguntas de demonstração (`docs/seed-questoes-qa-trainee2.sql`)
 * também não.
 *
 * Referência: wiki, US06-Localizar-Perguntas.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliador,
  criarPerguntaAberta,
  criarPerguntaFechada,
} = require('../../support/factories');
const { expectShape } = require('../../support/asserts');
const { runId } = require('../../support/dados');

describe('US-06 — Localizar perguntas', function () {
  // ==========================================================================
  descrever('GET /questions — listagem e filtros @escrita', function () {
    let avaliador;
    let abertaQualidade;
    let fechadaQualidade;
    let abertaOutroTema;

    before(async function () {
      avaliador = await novoAvaliador();

      abertaQualidade = await criarPerguntaAberta(avaliador, {
        enunciado: `[${runId}] O que caracteriza qualidade de software`,
        instrucoes: 'Responda em até 10 linhas.',
      });
      fechadaQualidade = await criarPerguntaFechada(avaliador, {
        enunciado: `[${runId}] Qual métrica indica qualidade do processo`,
      });
      abertaOutroTema = await criarPerguntaAberta(avaliador, {
        enunciado: `[${runId}] Descreva o ciclo de vida de um defeito`,
      });
    });

    it('[US-06/TC01] Listar apenas as perguntas do próprio avaliador | Permissão | CT01', async function () {
      // RN-06.1 — a listagem traz somente o banco do próprio avaliador.
      const outro = await novoAvaliador();
      const perguntaDoOutro = await criarPerguntaAberta(outro);

      const minhas = await como(avaliador).get('/questions');
      expect(minhas.status).to.equal(200);

      const ids = minhas.body.map((p) => p.id);
      expect(ids).to.include.members([
        abertaQualidade.id,
        fechadaQualidade.id,
        abertaOutroTema.id,
      ]);
      expect(ids, 'pergunta de outro avaliador não pode aparecer').to.not.include(
        perguntaDoOutro.id
      );

      // A recíproca também vale.
      const doOutro = await como(outro).get('/questions');
      expect(doOutro.body.map((p) => p.id)).to.deep.equal([perguntaDoOutro.id]);
    });

    it('[US-06/TC02] Filtrar perguntas pelo tipo | Positivo | CT02', async function () {
      // RN-06.2 — filtro por tipo.
      const fechadas = await como(avaliador).get('/questions?tipo=FECHADA');
      expect(fechadas.status).to.equal(200);
      expect(fechadas.body.map((p) => p.id)).to.deep.equal([fechadaQualidade.id]);
      fechadas.body.forEach((p) => expect(p.tipo).to.equal('FECHADA'));

      const abertas = await como(avaliador).get('/questions?tipo=ABERTA');
      expect(abertas.status).to.equal(200);
      expect(abertas.body.map((p) => p.id)).to.have.members([
        abertaQualidade.id,
        abertaOutroTema.id,
      ]);
      abertas.body.forEach((p) => expect(p.tipo).to.equal('ABERTA'));
    });

    it('[US-06/TC03] Buscar perguntas por palavra do enunciado | Positivo | CT03', async function () {
      // RN-06.3 — busca por palavra contida no enunciado.
      const resultado = await como(avaliador).get('/questions?busca=qualidade');

      expect(resultado.status).to.equal(200);
      expect(resultado.body.map((p) => p.id)).to.have.members([
        abertaQualidade.id,
        fechadaQualidade.id,
      ]);
      resultado.body.forEach((p) =>
        expect(p.enunciado.toLowerCase()).to.contain('qualidade')
      );
    });

    it('[US-06/TC04] Buscar com termo em caixa e acentuação diferentes | Borda | CT03', async function () {
      const comAcento = await criarPerguntaAberta(avaliador, {
        enunciado: `[${runId}] Como conduzir uma avaliação técnica de código`,
      });

      // Caixa diferente — atendido.
      const caixaAlta = await como(avaliador).get('/questions?busca=AVALIAÇÃO');
      expect(caixaAlta.status).to.equal(200);
      expect(
        caixaAlta.body.map((p) => p.id),
        'a busca deve ignorar a caixa das letras'
      ).to.include(comAcento.id);

      // Acentuação diferente — o critério de aceitação exige que também seja
      // ignorada. A consulta usa `mode: 'insensitive'` do Prisma, que trata
      // caixa mas NÃO acentos: seria preciso `unaccent` no PostgreSQL.
      // Este trecho FALHA de propósito — ver ACHADOS.md.
      const semAcento = await como(avaliador).get('/questions?busca=avaliacao');
      expect(semAcento.status).to.equal(200);
      expect(
        semAcento.body.map((p) => p.id),
        'a busca deve encontrar "avaliação" ao procurar por "avaliacao"'
      ).to.include(comAcento.id);
    });

    it('[US-06/TC05] Combinar filtro de tipo e busca por palavra | Positivo | CT04', async function () {
      // CT04 — o resultado atende aos dois critérios ao mesmo tempo.
      const resultado = await como(avaliador).get('/questions?tipo=ABERTA&busca=qualidade');

      expect(resultado.status).to.equal(200);
      expect(resultado.body.map((p) => p.id)).to.deep.equal([abertaQualidade.id]);
      expect(resultado.body[0].tipo).to.equal('ABERTA');
    });

    it('[US-06/TC06] Consulta sem resultados correspondentes | Borda | CT05', async function () {
      // CT05 — listagem vazia, e não erro.
      const resultado = await como(avaliador).get(
        '/questions?busca=termo-que-nao-existe-em-lugar-nenhum'
      );

      expect(resultado.status, 'consulta sem resultado não é erro').to.equal(200);
      expect(resultado.body).to.be.an('array').that.is.empty;
    });
  });

  // ==========================================================================
  descrever('GET /questions/:id — detalhes por tipo (CT06) @escrita', function () {
    let avaliador;

    before(async function () {
      avaliador = await novoAvaliador();
    });

    it('[US-06/TC07] Detalhar pergunta fechada com indicação da correta | Positivo | CT06', async function () {
      // RN-06.4 — para o avaliador, o detalhe mostra qual alternativa é a correta.
      const alternativas = [
        { texto: 'Resposta certa', correta: true },
        { texto: 'Resposta errada A', correta: false },
        { texto: 'Resposta errada B', correta: false },
      ];
      const pergunta = await criarPerguntaFechada(avaliador, { alternativas });

      const detalhe = await como(avaliador).get(`/questions/${pergunta.id}`);

      expect(detalhe.status).to.equal(200);
      expectShape(detalhe.body, { id: 'string', tipo: 'string', alternativas: 'array' });
      expect(detalhe.body.tipo).to.equal('FECHADA');
      expect(detalhe.body.alternativas).to.have.lengthOf(3);

      detalhe.body.alternativas.forEach((a) => {
        expect(a, 'cada alternativa indica se é a correta').to.have.property('correta');
      });
      const corretas = detalhe.body.alternativas.filter((a) => a.correta);
      expect(corretas).to.have.lengthOf(1);
      expect(corretas[0].texto).to.equal('Resposta certa');
    });

    it('[US-06/TC08] Detalhar pergunta aberta com as instruções | Positivo | CT06', async function () {
      const instrucoes = 'Fundamente a resposta com um exemplo prático.';
      const pergunta = await criarPerguntaAberta(avaliador, { instrucoes });

      const detalhe = await como(avaliador).get(`/questions/${pergunta.id}`);

      expect(detalhe.status).to.equal(200);
      expect(detalhe.body.tipo).to.equal('ABERTA');
      expect(detalhe.body.instrucoes).to.equal(instrucoes);
      expect(
        detalhe.body.alternativas || [],
        'pergunta aberta não tem alternativas'
      ).to.have.lengthOf(0);
    });
  });
});
