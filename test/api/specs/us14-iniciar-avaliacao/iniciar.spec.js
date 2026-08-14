'use strict';

/**
 * US-14 — Iniciar avaliação
 *
 * Casos de Camada `API` e `Ambas`. O TC09 (contagem na tela) é de Camada `Web`.
 *
 * Referência: wiki, US14-Iniciar-Avaliacao.md
 */
const { expect } = require('chai');
const { como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  novoAvaliado,
  montarProcessoPublicado,
  montarProvaEmAndamento,
  iniciarTentativa,
  salvarResposta,
} = require('../../support/factories');
const {
  expectErroDeRegra,
  expect403,
  expectShape,
} = require('../../support/asserts');
const { emDias } = require('../../support/dados');

describe('US-14 — Iniciar avaliação', function () {
  // ==========================================================================
  descrever('POST /attempts — início da avaliação @escrita', function () {
    it('[US-14/TC01] Iniciar uma avaliação disponível | Positivo | CT01, CT02', async function () {
      const cenario = await montarProcessoPublicado({
        processo: { tempoMinutos: 45 },
        perguntas: ['FECHADA', 'ABERTA'],
      });

      const inicio = await como(cenario.candidato).post('/attempts', {
        processoId: cenario.processo.id,
      });

      expect(inicio.status, `corpo: ${JSON.stringify(inicio.body)}`).to.equal(201);
      expectShape(inicio.body, {
        id: 'string',
        status: 'string',
        iniciadoEm: 'string',
        tempoRestanteSegundos: 'number',
        questoes: 'array',
      });
      expect(inicio.body.status).to.equal('EM_ANDAMENTO');
      expect(inicio.body.questoes).to.have.lengthOf(2);
    });

    it('[US-14/TC02] Horário de início registrado corretamente | Positivo | CT01', async function () {
      // RN-14.1 — data e hora do início são persistidas no momento da ação.
      const cenario = await montarProcessoPublicado();

      const antes = Date.now();
      const inicio = await iniciarTentativa(cenario.candidato, cenario.processo.id);
      const depois = Date.now();

      const iniciadoEm = new Date(inicio.iniciadoEm).getTime();
      expect(Number.isNaN(iniciadoEm), 'iniciadoEm precisa ser uma data válida').to.equal(false);
      // Tolerância de um segundo para cada lado: o relógio comparado é o do
      // servidor, e a asserção não pode depender de sincronia perfeita.
      expect(iniciadoEm).to.be.at.least(antes - 1000);
      expect(iniciadoEm).to.be.at.most(depois + 1000);

      // O valor persiste entre consultas.
      const detalhe = await como(cenario.candidato).get(`/attempts/${inicio.id}`);
      expect(detalhe.body.iniciadoEm).to.equal(inicio.iniciadoEm);
    });

    it('[US-14/TC03] Contagem regressiva iniciada com o tempo limite do processo | Positivo | CT02', async function () {
      // RN-14.2 — a contagem parte do tempo limite configurado no processo.
      const tempoMinutos = 30;
      const cenario = await montarProcessoPublicado({ processo: { tempoMinutos } });

      const inicio = await iniciarTentativa(cenario.candidato, cenario.processo.id);

      const totalEsperado = tempoMinutos * 60;
      expect(inicio.tempoRestanteSegundos).to.be.at.most(totalEsperado);
      // Margem para o tempo gasto entre o início e a resposta chegar aqui.
      expect(inicio.tempoRestanteSegundos).to.be.at.least(totalEsperado - 10);
    });

    it('[US-14/TC08] Perguntas apresentadas na ordem definida no processo | Positivo | CT06', async function () {
      // CT06 — a ordem configurada no processo é a ordem entregue ao candidato.
      const cenario = await montarProcessoPublicado({
        perguntas: [
          { tipo: 'ABERTA', enunciado: 'Primeira da ordem' },
          { tipo: 'FECHADA', enunciado: 'Segunda da ordem' },
          { tipo: 'ABERTA', enunciado: 'Terceira da ordem' },
        ],
      });

      const inicio = await iniciarTentativa(cenario.candidato, cenario.processo.id);

      expect(inicio.questoes.map((q) => q.ordem)).to.deep.equal([1, 2, 3]);
      expect(inicio.questoes.map((q) => q.perguntaId)).to.deep.equal(
        cenario.perguntas.map((p) => p.id)
      );

      // Durante a prova, o gabarito das fechadas não pode ser exposto.
      const fechada = inicio.questoes.find((q) => q.tipo === 'FECHADA');
      expect(fechada.alternativas, 'as alternativas são apresentadas').to.be.an('array');
      fechada.alternativas.forEach((a) => {
        expect(a, 'o gabarito não pode aparecer durante a prova').to.not.have.property(
          'correta'
        );
      });
    });
  });

  // ==========================================================================
  descrever('POST /attempts — tentativa única (RN-14.3, RN-14.4) @escrita', function () {
    it('[US-14/TC04] Tentar iniciar uma avaliação já iniciada | Negativo | CT03', async function () {
      // RN-14.3 e RN-14.4. O critério de aceitação diz "a ação é impedida E
      // retorno ao ponto em que parei sem reiniciar o tempo" — a intenção é
      // clara: nada de prova nova.
      //
      // A aplicação atende retomando a tentativa existente (ADR-012), e não com
      // um erro. O que é verificado aqui é a garantia que importa: uma segunda
      // chamada não cria outra tentativa nem devolve o cronômetro cheio.
      const cenario = await montarProvaEmAndamento({ processo: { tempoMinutos: 30 } });

      const segunda = await como(cenario.candidato).post('/attempts', {
        processoId: cenario.processo.id,
      });

      expect(segunda.status).to.equal(201);
      expect(segunda.body.id, 'precisa ser a MESMA tentativa').to.equal(cenario.tentativa.id);
      expect(segunda.body.iniciadoEm, 'o início não é reescrito').to.equal(
        cenario.tentativa.iniciadoEm
      );
      expect(
        segunda.body.tempoRestanteSegundos,
        'o cronômetro não volta ao total'
      ).to.be.at.most(cenario.tentativa.tempoRestanteSegundos);

      // E o candidato continua com uma única tentativa.
      const minhas = await como(cenario.candidato).get('/attempts/my');
      expect(minhas.body.filter((a) => a.id === cenario.tentativa.id)).to.have.lengthOf(1);
      expect(minhas.body).to.have.lengthOf(1);
    });

    it('[US-14/TC05] Retomar a avaliação sem reiniciar o tempo | Borda | CT04', async function () {
      // CT04 — o candidato retorna ao ponto em que parou.
      const cenario = await montarProvaEmAndamento({ perguntas: ['ABERTA'] });
      const texto = 'Resposta escrita antes da interrupção.';

      await salvarResposta(cenario.candidato, {
        tentativaId: cenario.tentativa.id,
        perguntaId: cenario.perguntas[0].id,
        textoResposta: texto,
      });

      // Simula o retorno: nova chamada de início, como faria quem clicou de
      // novo no processo.
      const retomada = await como(cenario.candidato).post('/attempts', {
        processoId: cenario.processo.id,
      });

      expect(retomada.status).to.equal(201);
      expect(retomada.body.id).to.equal(cenario.tentativa.id);
      expect(retomada.body.status).to.equal('EM_ANDAMENTO');

      const questao = retomada.body.questoes.find(
        (q) => q.perguntaId === cenario.perguntas[0].id
      );
      expect(questao.respostaAtual, 'a resposta anterior é devolvida').to.exist;
      expect(questao.respostaAtual.textoResposta).to.equal(texto);
    });
  });

  // ==========================================================================
  descrever('POST /attempts — restrições de acesso (CT05) @escrita', function () {
    it('[US-14/TC06] Iniciar avaliação de processo ao qual não estou vinculado | Permissão | CT05', async function () {
      const cenario = await montarProcessoPublicado();
      const estranho = await novoAvaliado();

      const inicio = await como(estranho).post('/attempts', {
        processoId: cenario.processo.id,
      });

      expect403(inicio, 'posse', /Você não está vinculado a este processo/);
    });

    it('[US-14/TC07] Iniciar avaliação fora da janela de datas | Negativo | CT05', async function () {
      // Antes do início.
      const futuro = await montarProcessoPublicado({
        processo: { dataInicio: emDias(5), dataFim: emDias(10) },
      });
      const antes = await como(futuro.candidato).post('/attempts', {
        processoId: futuro.processo.id,
      });
      expectErroDeRegra(antes, 400, 'A avaliação ainda não está disponível');

      // Depois do término.
      const encerrado = await montarProcessoPublicado({
        processo: { dataInicio: emDias(-10), dataFim: emDias(-1) },
      });
      const depois = await como(encerrado.candidato).post('/attempts', {
        processoId: encerrado.processo.id,
      });
      expectErroDeRegra(depois, 400, 'O período da avaliação foi encerrado');

      // Nenhuma tentativa foi criada em qualquer um dos casos.
      const minhas = await como(futuro.candidato).get('/attempts/my');
      expect(minhas.body).to.have.lengthOf(0);
    });
  });
});
