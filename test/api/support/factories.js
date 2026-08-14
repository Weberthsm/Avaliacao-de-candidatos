'use strict';

/**
 * Criação de massa de teste — sempre por HTTP.
 *
 * Três razões para não inserir direto no banco:
 *  - funciona igual nos três ambientes (local, homologação, produção);
 *  - o próprio setup exercita o encadeamento obrigatório (login do administrador
 *    → criação de usuário → login do usuário), então uma quebra ali aparece cedo
 *    e com mensagem clara;
 *  - inserir por SQL contorna as regras de negócio e produz estados que a
 *    aplicação nunca produziria — massa que testa uma realidade inexistente.
 *
 * Como não existe autocadastro na aplicação, todo usuário nasce de um
 * `POST /users` feito pelo administrador do seed.
 */
const { api, como } = require('./http');
const { ctx } = require('../setup/contexto');
const { emailUnico, unico, tituloUnico } = require('./dados');

const SENHA_PADRAO = 'Senha@123';

/** Sessões já abertas, por e-mail. Evita relogar o mesmo ator. */
const sessoes = new Map();

/**
 * @typedef {object} Ator
 * @property {string} [id]
 * @property {string} nome
 * @property {string} email
 * @property {string} senha
 * @property {'ADMIN'|'AVALIADOR'|'AVALIADO'} perfil
 * @property {string} [token]
 * @property {string} [refreshToken]
 */

/** Autentica o ator e preenche token/refreshToken/id. Idempotente. */
async function autenticar(ator) {
  if (ator.token) return ator;

  const resposta = await api()
    .post('/auth/login')
    .send({ email: ator.email, senha: ator.senha });

  if (resposta.status !== 200) {
    throw new Error(
      `Falha ao autenticar ${ator.email} (perfil ${ator.perfil}): ` +
        `${resposta.status} ${JSON.stringify(resposta.body)}\n` +
        'Confira TEST_ENV e as credenciais do arquivo de ambiente correspondente.'
    );
  }

  ator.token = resposta.body.accessToken;
  ator.refreshToken = resposta.body.refreshToken;
  ator.id = resposta.body.usuario.id;
  ator.perfil = resposta.body.usuario.perfil;
  sessoes.set(ator.email, ator);
  return ator;
}

/** Administrador do seed. Uma única sessão para toda a execução. */
async function admin() {
  const { email, senha } = ctx().admin;
  if (sessoes.has(email)) return sessoes.get(email);
  return autenticar({ nome: 'Administrador', email, senha, perfil: 'ADMIN' });
}

/**
 * Cria um usuário e devolve o ator correspondente — ainda sem sessão.
 * Use `novoAvaliador`/`novoAvaliado` quando precisar do ator já autenticado.
 */
async function criarUsuario(perfil, dados = {}) {
  const ator = {
    nome: dados.nome || `${perfil.toLowerCase()} ${unico()}`,
    email: dados.email || emailUnico(perfil.toLowerCase()),
    senha: dados.senha || SENHA_PADRAO,
    perfil,
  };

  const corpo = { nome: ator.nome, email: ator.email, senha: ator.senha, perfil };
  if (dados.telefone !== undefined) corpo.telefone = dados.telefone;

  const administrador = await admin();
  const resposta = await como(administrador).post('/users', corpo);

  if (resposta.status !== 201) {
    throw new Error(
      `Falha ao criar usuário ${perfil}: ${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }

  ator.id = resposta.body.id;
  ator.resposta = resposta.body;
  return ator;
}

async function novoAvaliador(dados) {
  return autenticar(await criarUsuario('AVALIADOR', dados));
}

async function novoAvaliado(dados) {
  return autenticar(await criarUsuario('AVALIADO', dados));
}

async function novoAdministrador(dados) {
  return autenticar(await criarUsuario('ADMIN', dados));
}

/**
 * Ator descartável e sem sessão, para cenários que sujam o estado do usuário
 * (bloqueio por tentativas, troca de senha). Nunca use o administrador do seed
 * nesses casos: ele é usado por toda a suíte.
 */
async function usuarioDescartavel(perfil = 'AVALIADO', dados = {}) {
  return criarUsuario(perfil, dados);
}

/** Trio de alternativas com exatamente uma correta — o formato válido mínimo. */
function alternativasPadrao() {
  return [
    { texto: 'Alternativa correta', correta: true },
    { texto: 'Alternativa incorreta A', correta: false },
    { texto: 'Alternativa incorreta B', correta: false },
  ];
}

/**
 * Cria uma pergunta no banco do avaliador informado.
 *
 * Para perguntas fechadas, `alternativas` recebe um conjunto válido por padrão;
 * passe o seu quando o teste for justamente sobre alternativas.
 */
async function criarPergunta(avaliador, dados = {}) {
  const tipo = dados.tipo || 'ABERTA';

  const corpo = {
    enunciado: dados.enunciado || tituloUnico(`Pergunta ${tipo.toLowerCase()}`),
    tipo,
    peso: dados.peso !== undefined ? dados.peso : 10,
  };

  if (dados.instrucoes !== undefined) corpo.instrucoes = dados.instrucoes;
  if (dados.gabarito !== undefined) corpo.gabarito = dados.gabarito;

  if (tipo === 'FECHADA') {
    corpo.alternativas = dados.alternativas || alternativasPadrao();
  } else if (dados.alternativas !== undefined) {
    corpo.alternativas = dados.alternativas;
  }

  const resposta = await como(avaliador).post('/questions', corpo);

  if (resposta.status !== 201) {
    throw new Error(
      `Falha ao criar pergunta ${tipo}: ${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }
  return resposta.body;
}

const criarPerguntaAberta = (avaliador, dados) =>
  criarPergunta(avaliador, { ...dados, tipo: 'ABERTA' });

const criarPerguntaFechada = (avaliador, dados) =>
  criarPergunta(avaliador, { ...dados, tipo: 'FECHADA' });

/**
 * Vincula perguntas a um processo.
 *
 * É o que torna uma pergunta "usada em uma avaliação" e, por RN-07.1, bloqueia
 * sua edição e exclusão.
 */
async function vincularPerguntas(avaliador, processoId, perguntas) {
  const lista = [].concat(perguntas);
  const corpo = {
    perguntas: lista.map((p, indice) => ({
      perguntaId: typeof p === 'string' ? p : p.id,
      ordem: indice + 1,
    })),
  };

  const resposta = await como(avaliador).post(`/processes/${processoId}/questions`, corpo);

  if (resposta.status !== 201) {
    throw new Error(
      `Falha ao vincular perguntas ao processo ${processoId}: ` +
        `${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }
  return resposta.body;
}

/** Pergunta já vinculada a um processo — pré-condição das travas da US-07. */
async function criarPerguntaVinculada(avaliador, dados = {}) {
  const pergunta = await criarPergunta(avaliador, dados);
  const processo = await criarProcesso(avaliador);
  await vincularPerguntas(avaliador, processo.id, pergunta);
  return { pergunta, processo };
}

/**
 * Vincula candidatos ao processo.
 *
 * O corpo esperado usa `candidatoIds` — a wiki documenta `candidatos`, que com
 * `forbidNonWhitelisted` seria rejeitado. Ver ACHADOS.md.
 */
async function vincularCandidatos(avaliador, processoId, candidatos) {
  const lista = [].concat(candidatos);
  const corpo = {
    candidatoIds: lista.map((c) => (typeof c === 'string' ? c : c.id)),
  };

  const resposta = await como(avaliador).post(`/processes/${processoId}/candidates`, corpo);

  if (resposta.status !== 201) {
    throw new Error(
      `Falha ao vincular candidatos ao processo ${processoId}: ` +
        `${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }
  return resposta.body;
}

/** Publica o processo, tornando-o ATIVO para os candidatos vinculados. */
async function publicarProcesso(avaliador, processoId) {
  const resposta = await como(avaliador).patch(`/processes/${processoId}/publish`);

  if (resposta.status !== 200) {
    throw new Error(
      `Falha ao publicar o processo ${processoId}: ` +
        `${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }
  return resposta.body;
}

/**
 * Monta a cadeia completa até um processo pronto para os candidatos:
 * avaliador → perguntas → processo → vínculos → publicação → candidatos.
 *
 * Cada chamada cria atores novos por padrão. Isso não é desperdício: a aplicação
 * permite uma única tentativa por par (processo, candidato), então reaproveitar
 * candidato entre cenários de prova produziria resultados silenciosamente
 * errados — o segundo teste receberia a tentativa do primeiro.
 */
async function montarProcessoPublicado(opcoes = {}) {
  const avaliador = opcoes.avaliador || (await novoAvaliador());

  const especificacoes = opcoes.perguntas || ['FECHADA', 'ABERTA'];
  const perguntas = [];
  for (const especificacao of especificacoes) {
    const dados = typeof especificacao === 'string' ? { tipo: especificacao } : especificacao;
    perguntas.push(await criarPergunta(avaliador, dados));
  }

  const quantidade = opcoes.candidatos === undefined ? 1 : opcoes.candidatos;
  const candidatos = Array.isArray(quantidade)
    ? quantidade
    : await Promise.all(Array.from({ length: quantidade }, () => novoAvaliado()));

  const processo = await criarProcesso(avaliador, opcoes.processo);
  await vincularPerguntas(avaliador, processo.id, perguntas);
  if (candidatos.length) await vincularCandidatos(avaliador, processo.id, candidatos);

  const publicado =
    opcoes.publicar === false ? processo : await publicarProcesso(avaliador, processo.id);

  return {
    avaliador,
    perguntas,
    candidatos,
    candidato: candidatos[0],
    processo: publicado,
  };
}

/**
 * Cria um processo avaliativo em rascunho, de propriedade do avaliador informado.
 *
 * Versão mínima: título, tempo, nota e modo de aprovação. Candidatos e publicação
 * entram com os épicos de processo avaliativo.
 */
async function criarProcesso(avaliador, dados = {}) {
  const corpo = {
    titulo: dados.titulo || tituloUnico('Processo'),
    tempoMinutos: dados.tempoMinutos || 60,
    notaMinima: dados.notaMinima !== undefined ? dados.notaMinima : 60,
    modoAprovacao: dados.modoAprovacao || 'AUTOMATICO',
  };

  // Campos opcionais só entram quando informados: `forbidNonWhitelisted` está
  // ativo, e enviar `undefined` explicitamente muda o corpo serializado.
  for (const campo of ['descricao', 'exibirGabarito', 'dataInicio', 'dataFim']) {
    if (dados[campo] !== undefined) corpo[campo] = dados[campo];
  }

  const resposta = await como(avaliador).post('/processes', corpo);

  if (resposta.status !== 201) {
    throw new Error(
      `Falha ao criar processo: ${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }
  return resposta.body;
}

/**
 * Inicia a avaliação de um processo.
 *
 * A aplicação é idempotente aqui (RN-14.4): se já houver tentativa para o par
 * candidato/processo, ela é retomada em vez de recriada. Por isso os cenários de
 * prova sempre nascem com candidato novo — reaproveitar produziria a tentativa
 * de outro teste, com tempo já corrido e respostas já dadas.
 */
async function iniciarTentativa(candidato, processoId) {
  const resposta = await como(candidato).post('/attempts', { processoId });

  if (resposta.status !== 201) {
    throw new Error(
      `Falha ao iniciar a avaliação do processo ${processoId}: ` +
        `${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }
  return resposta.body;
}

/** Salva (ou substitui) a resposta de uma questão. */
async function salvarResposta(candidato, dados) {
  const corpo = { tentativaId: dados.tentativaId, perguntaId: dados.perguntaId };
  if (dados.textoResposta !== undefined) corpo.textoResposta = dados.textoResposta;
  if (dados.alternativaId !== undefined) corpo.alternativaId = dados.alternativaId;

  const resposta = await como(candidato).put('/answers', corpo);

  if (resposta.status !== 200) {
    throw new Error(
      `Falha ao salvar resposta da pergunta ${dados.perguntaId}: ` +
        `${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }
  return resposta.body;
}

/**
 * Responde todas as questões da tentativa.
 *
 * As alternativas vêm do detalhe da tentativa, e não da pergunta criada pelo
 * avaliador: durante a prova a API não expõe qual é a correta, e o teste precisa
 * trabalhar com o que o candidato realmente enxerga. `acertar` decide se a
 * escolha usa o gabarito conhecido pelo teste.
 */
async function responderTudo(candidato, tentativaId, { acertar = true } = {}) {
  const detalhe = await como(candidato).get(`/attempts/${tentativaId}`);
  if (detalhe.status !== 200) {
    throw new Error(
      `Falha ao ler a tentativa ${tentativaId}: ${detalhe.status} ${JSON.stringify(detalhe.body)}`
    );
  }

  for (const questao of detalhe.body.questoes) {
    if (questao.tipo === 'ABERTA') {
      await salvarResposta(candidato, {
        tentativaId,
        perguntaId: questao.perguntaId,
        textoResposta: `Resposta dissertativa para "${questao.enunciado}".`,
      });
    } else {
      const alternativas = questao.alternativas || [];
      // A ordem devolvida é a de criação; a factory cria a correta primeiro.
      const escolhida = acertar ? alternativas[0] : alternativas[alternativas.length - 1];
      await salvarResposta(candidato, {
        tentativaId,
        perguntaId: questao.perguntaId,
        alternativaId: escolhida.id,
      });
    }
  }

  return detalhe.body.questoes;
}

/** Finaliza e envia a avaliação. */
async function enviarTentativa(candidato, tentativaId) {
  const resposta = await como(candidato).patch(`/attempts/${tentativaId}/submit`);

  if (resposta.status !== 200) {
    throw new Error(
      `Falha ao enviar a avaliação ${tentativaId}: ` +
        `${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }
  return resposta.body;
}

/** Processo publicado com a avaliação já iniciada pelo candidato. */
async function montarProvaEmAndamento(opcoes = {}) {
  const cenario = await montarProcessoPublicado(opcoes);
  const tentativa = await iniciarTentativa(cenario.candidato, cenario.processo.id);
  return { ...cenario, tentativa };
}

/** Avaliação respondida e enviada — ponto de partida da correção. */
async function montarProvaEnviada(opcoes = {}) {
  const cenario = await montarProvaEmAndamento(opcoes);
  await responderTudo(cenario.candidato, cenario.tentativa.id, {
    acertar: opcoes.acertar !== false,
  });
  const envio = await enviarTentativa(cenario.candidato, cenario.tentativa.id);
  return { ...cenario, envio };
}

/**
 * Visão de correção do avaliador.
 *
 * É a única rota que expõe o `respostaId` — identificador que `PUT /answers/:id/grade`
 * exige. Ela enumera pela composição do processo, então também traz as questões
 * que o candidato deixou em branco.
 */
async function verCorrecao(avaliador, tentativaId) {
  const resposta = await como(avaliador).get(`/attempts/${tentativaId}/correction`);

  if (resposta.status !== 200) {
    throw new Error(
      `Falha ao abrir a correção de ${tentativaId}: ` +
        `${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }
  return resposta.body;
}

/** Atribui pontuação a uma questão aberta já enviada. */
async function corrigirAberta(avaliador, respostaId, pontos, observacao) {
  const corpo = { pontos };
  if (observacao !== undefined) corpo.observacao = observacao;

  const resposta = await como(avaliador).put(`/answers/${respostaId}/grade`, corpo);

  if (resposta.status !== 200) {
    throw new Error(
      `Falha ao corrigir a resposta ${respostaId}: ` +
        `${resposta.status} ${JSON.stringify(resposta.body)}`
    );
  }
  return resposta.body;
}

/**
 * Corrige todas as questões abertas da tentativa, fechando a avaliação.
 *
 * `pontosPorAberta` aceita um número (mesmo valor para todas) ou uma função
 * `(questao, indice) => pontos`, para cenários em que cada questão precisa de
 * pontuação diferente.
 */
async function corrigirTodasAsAbertas(avaliador, tentativaId, pontosPorAberta = 10) {
  const correcao = await verCorrecao(avaliador, tentativaId);
  const abertas = correcao.respostas.filter((r) => r.tipo === 'ABERTA');

  const corrigidas = [];
  for (const [indice, questao] of abertas.entries()) {
    const pontos =
      typeof pontosPorAberta === 'function'
        ? pontosPorAberta(questao, indice)
        : pontosPorAberta;
    await corrigirAberta(avaliador, questao.respostaId, pontos);
    corrigidas.push({ ...questao, pontos });
  }
  return corrigidas;
}

/**
 * Avaliação enviada e com todas as abertas corrigidas — ou seja, `CORRIGIDA`.
 * É o ponto de partida dos cenários de resultado, aprovação e feedback.
 */
async function montarProvaCorrigida(opcoes = {}) {
  const cenario = await montarProvaEnviada(opcoes);
  const correcoes = await corrigirTodasAsAbertas(
    cenario.avaliador,
    cenario.tentativa.id,
    opcoes.pontosPorAberta !== undefined ? opcoes.pontosPorAberta : 10
  );
  return { ...cenario, correcoes };
}

module.exports = {
  SENHA_PADRAO,
  autenticar,
  admin,
  criarUsuario,
  novoAvaliador,
  novoAvaliado,
  novoAdministrador,
  usuarioDescartavel,
  criarProcesso,
  alternativasPadrao,
  criarPergunta,
  criarPerguntaAberta,
  criarPerguntaFechada,
  vincularPerguntas,
  criarPerguntaVinculada,
  vincularCandidatos,
  publicarProcesso,
  montarProcessoPublicado,
  iniciarTentativa,
  salvarResposta,
  responderTudo,
  enviarTentativa,
  montarProvaEmAndamento,
  montarProvaEnviada,
  verCorrecao,
  corrigirAberta,
  corrigirTodasAsAbertas,
  montarProvaCorrigida,
};
