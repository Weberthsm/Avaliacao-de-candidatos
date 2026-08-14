'use strict';

/**
 * Asserções sobre o contrato HTTP da aplicação.
 *
 * Três fatos do contrato real moldam estes helpers:
 *
 * 1. O campo `error` NÃO é uma categoria de negócio. O filtro global repassa a
 *    reason phrase padrão do Nest — "Bad Request", "Forbidden", "Conflict".
 *    Asserir `error === 'ValidationError'` nunca passaria.
 *
 * 2. `message` muda de tipo conforme a origem do erro: é ARRAY de strings quando
 *    vem do ValidationPipe (DTO inválido) e STRING quando vem de uma regra de
 *    negócio no service. Esse é o discriminador confiável entre os dois.
 *
 * 3. O status 403 cobre quatro situações distintas — perfil, posse, bloqueio de
 *    acesso e estado do recurso. Asserir só o código deixaria passar um teste que
 *    recebeu o 403 errado.
 *
 * Todo helper de erro passa por `expectEnvelopeDeErro`, então o formato do
 * envelope acaba verificado em toda asserção da suíte, sem teste dedicado.
 */
const { expect } = require('chai');

/** Reason phrase que o Nest emite para cada status. */
const REASON_PHRASE = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  500: 'Internal Server Error',
};

/** As quatro naturezas distintas de 403 na aplicação. */
const CATEGORIAS_403 = {
  perfil: {
    padrao: /^Você não tem permissão para esta ação$/,
    descricao: 'perfil sem permissão para a operação',
  },
  bloqueio: {
    padrao: /^Acesso bloqueado temporariamente\. Tente mais tarde$/,
    descricao: 'conta temporariamente bloqueada',
  },
  posse: {
    padrao: /(pertence a outro|não está vinculado)/i,
    descricao: 'recurso pertence a outro usuário',
  },
  estado: {
    padrao: /^Apenas processos em rascunho podem ser alterados$/,
    descricao: 'recurso em estado que não permite a operação',
  },
};

function resumir(resposta) {
  return JSON.stringify(resposta.body);
}

/**
 * Envelope de erro padronizado: { statusCode, error, message, timestamp, path }.
 * Devolve o corpo para encadear asserções específicas.
 */
function expectEnvelopeDeErro(resposta, status) {
  expect(resposta.status, `status inesperado. Corpo: ${resumir(resposta)}`).to.equal(status);

  const corpo = resposta.body;
  expect(corpo, 'corpo do erro').to.be.an('object');
  expect(corpo).to.have.all.keys('statusCode', 'error', 'message', 'timestamp', 'path');
  expect(corpo.statusCode, 'statusCode do corpo diverge do status HTTP').to.equal(status);

  if (REASON_PHRASE[status]) {
    expect(corpo.error, 'reason phrase').to.equal(REASON_PHRASE[status]);
  }
  expect(corpo.timestamp, 'timestamp ISO-8601').to.match(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z?$/);
  expect(Number.isNaN(Date.parse(corpo.timestamp)), 'timestamp parseável').to.equal(false);
  expect(corpo.path, 'path').to.be.a('string').and.not.empty;

  return corpo;
}

/**
 * Erro de regra de negócio: `message` é string, e o texto é contrato com o
 * usuário — vem escrito nos critérios de aceitação.
 */
function expectErroDeRegra(resposta, status, mensagem) {
  const corpo = expectEnvelopeDeErro(resposta, status);
  expect(
    corpo.message,
    `esperava message string (regra de negócio), veio ${JSON.stringify(corpo.message)}`
  ).to.be.a('string');
  if (mensagem instanceof RegExp) {
    expect(corpo.message).to.match(mensagem);
  } else if (typeof mensagem === 'string') {
    expect(corpo.message).to.equal(mensagem);
  }
  return corpo;
}

/**
 * Erro de validação de DTO: `message` é array.
 *
 * Casa por expressão regular sobre o array, nunca por igualdade: a ordem em que
 * o class-validator emite os constraints não é garantida, e os textos padrão
 * mudam entre versões da biblioteca.
 */
function expectErroDeValidacao(resposta, padrao, status = 400) {
  const corpo = expectEnvelopeDeErro(resposta, status);
  expect(
    corpo.message,
    `esperava message array (ValidationPipe), veio ${JSON.stringify(corpo.message)}`
  ).to.be.an('array').that.is.not.empty;

  if (padrao) {
    const padroes = Array.isArray(padrao) ? padrao : [padrao];
    for (const p of padroes) {
      const bate = corpo.message.some((m) => (p instanceof RegExp ? p.test(m) : m.includes(p)));
      expect(bate, `nenhuma mensagem casou ${p}. Recebido: ${JSON.stringify(corpo.message)}`)
        .to.equal(true);
    }
  }
  return corpo;
}

/**
 * Erro 400 cujo texto pode vir das duas origens.
 *
 * Existe por causa de casos como "Informe ao menos duas alternativas": com uma
 * alternativa o `@ArrayMinSize` dispara (array); sem o campo, a validação é
 * pulada e a regra no service dispara (string). Mesma frase, formatos diferentes.
 */
function expectErro400ComTexto(resposta, texto) {
  const corpo = expectEnvelopeDeErro(resposta, 400);
  const mensagens = Array.isArray(corpo.message) ? corpo.message : [corpo.message];
  const bate = mensagens.some((m) => m === texto || m.includes(texto));
  expect(bate, `esperava a mensagem "${texto}". Recebido: ${JSON.stringify(corpo.message)}`)
    .to.equal(true);
  return corpo;
}

/**
 * 403 desambiguado.
 * @param {'perfil'|'posse'|'bloqueio'|'estado'} categoria
 */
function expect403(resposta, categoria, padraoAdicional) {
  const definicao = CATEGORIAS_403[categoria];
  expect(definicao, `categoria de 403 desconhecida: ${categoria}`).to.be.an('object');

  const corpo = expectEnvelopeDeErro(resposta, 403);
  expect(corpo.message, 'mensagem do 403').to.be.a('string');
  expect(
    corpo.message,
    `esperava 403 por ${definicao.descricao}, veio "${corpo.message}"`
  ).to.match(definicao.padrao);

  if (padraoAdicional) expect(corpo.message).to.match(padraoAdicional);
  return corpo;
}

/** 401 — sem token, token inválido ou credenciais incorretas. */
function expect401(resposta, mensagem) {
  return expectErroDeRegra(resposta, 401, mensagem);
}

/**
 * Contrato de uma resposta de sucesso: presença e tipo dos campos.
 *
 * Sem comparação de objeto inteiro: os identificadores são UUID e os timestamps
 * mudam a cada execução, então um snapshot seria reescrito toda vez.
 *
 *   expectShape(res.body, { id: 'string', telefone: 'string|null' })
 */
function expectShape(objeto, especificacao) {
  expect(objeto, 'objeto a verificar').to.be.an('object');
  for (const [campo, tipos] of Object.entries(especificacao)) {
    expect(objeto, `campo ausente: ${campo}`).to.have.property(campo);
    const valor = objeto[campo];
    const aceito = tipos.split('|').some((tipo) => {
      const t = tipo.trim();
      if (t === 'null') return valor === null;
      if (t === 'array') return Array.isArray(valor);
      return typeof valor === t; // eslint-disable-line valid-typeof
    });
    expect(aceito, `${campo}=${JSON.stringify(valor)} não é do tipo ${tipos}`).to.equal(true);
  }
  return objeto;
}

/** Nenhuma resposta pode expor credenciais, em nenhum formato. */
function expectSemCredenciais(objeto) {
  const proibidos = ['senha', 'senhaHash', 'senha_hash', 'password', 'passwordHash'];
  for (const campo of proibidos) {
    expect(objeto, `a resposta expôs o campo "${campo}"`).to.not.have.property(campo);
  }
  return objeto;
}

module.exports = {
  expectEnvelopeDeErro,
  expectErroDeRegra,
  expectErroDeValidacao,
  expectErro400ComTexto,
  expect403,
  expect401,
  expectShape,
  expectSemCredenciais,
  REASON_PHRASE,
  CATEGORIAS_403,
};
