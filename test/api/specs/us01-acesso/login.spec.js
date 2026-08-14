'use strict';

/**
 * US-01 — Acesso ao sistema
 *
 * Casos de Camada `API` e `Ambas`. Os de Camada `Web` (TC09, TC10, TC13) ficam
 * para a suíte de interface.
 *
 * Referência: wiki, US01-Acesso-ao-Sistema.md
 */
const { expect } = require('chai');
const { api, como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const {
  autenticar,
  criarUsuario,
  usuarioDescartavel,
  SENHA_PADRAO,
} = require('../../support/factories');
const { expectErroDeRegra, expectErroDeValidacao, expect403, expectShape, expectSemCredenciais } =
  require('../../support/asserts');
const relogio = require('../../support/relogio');
const tokens = require('../../support/tokens');
const { emailUnico } = require('../../support/dados');

const SENHA_ERRADA = 'Errada@999';

describe('US-01 — Acesso ao sistema', function () {
  // ==========================================================================
  descrever('POST /auth/login — credenciais @escrita', function () {
    let usuario;

    before(async function () {
      usuario = await criarUsuario('AVALIADOR');
    });

    it('[US-01/TC01] Acesso com credenciais válidas | Positivo | CT02', async function () {
      const resposta = await api()
        .post('/auth/login')
        .send({ email: usuario.email, senha: usuario.senha });

      expect(resposta.status).to.equal(200);
      expectShape(resposta.body, {
        accessToken: 'string',
        refreshToken: 'string',
        usuario: 'object',
      });
      // Formato de JWT: três segmentos separados por ponto.
      expect(resposta.body.accessToken).to.match(/^[\w-]+\.[\w-]+\.[\w-]+$/);
      expect(resposta.body.usuario).to.include({
        id: usuario.id,
        email: usuario.email,
        perfil: 'AVALIADOR',
      });
      expectSemCredenciais(resposta.body.usuario);
    });

    it('[US-01/TC02] Acesso sem informar os campos obrigatórios | Negativo | CT01', async function () {
      // A wiki trata "campos obrigatórios" como uma condição única (CT01), então
      // as variações ficam dentro do caso — dividir em três `it` quebraria o
      // mapeamento de um para um com o TC.
      const variacoes = [
        { descricao: 'corpo vazio', corpo: {}, esperado: /e-?mail/i },
        { descricao: 'sem senha', corpo: { email: usuario.email }, esperado: /senha/i },
        { descricao: 'sem e-mail', corpo: { senha: usuario.senha }, esperado: /e-?mail/i },
      ];

      for (const { descricao, corpo, esperado } of variacoes) {
        const resposta = await api().post('/auth/login').send(corpo);
        expectErroDeValidacao(resposta, esperado);
        expect(resposta.body.message, `variação: ${descricao}`).to.be.an('array');
      }
    });

    it('[US-01/TC03] Acesso com senha incorreta | Negativo | CT03', async function () {
      const alvo = await usuarioDescartavel('AVALIADO');
      const resposta = await api()
        .post('/auth/login')
        .send({ email: alvo.email, senha: SENHA_ERRADA });

      expectErroDeRegra(resposta, 401, 'Credenciais inválidas');
    });

    it('[US-01/TC04] Acesso com usuário não cadastrado | Negativo | CT03', async function () {
      const resposta = await api()
        .post('/auth/login')
        .send({ email: emailUnico('inexistente'), senha: SENHA_PADRAO });

      // Mensagem deliberadamente igual à de senha incorreta: a resposta não pode
      // revelar se o e-mail existe.
      expectErroDeRegra(resposta, 401, 'Credenciais inválidas');
    });
  });

  // ==========================================================================
  // Bloqueio temporário — RN-01.2.
  //
  // Os casos abaixo formam uma máquina de estados sobre um mesmo usuário e
  // dependem da ordem de execução. É proposital: o comportamento sob teste é
  // justamente a transição entre tentativas.
  descrever('POST /auth/login — bloqueio temporário (RN-01.2) @escrita @db', function () {
    let alvo;

    before(async function () {
      alvo = await usuarioDescartavel('AVALIADO');
    });

    const errar = () =>
      api().post('/auth/login').send({ email: alvo.email, senha: SENHA_ERRADA });

    it('[US-01/TC05] Bloqueio temporário após cinco tentativas incorretas | Negativo | CT04', async function () {
      for (let tentativa = 1; tentativa <= 4; tentativa += 1) {
        expectErroDeRegra(await errar(), 401, 'Credenciais inválidas');
      }

      // A quinta falha grava o bloqueio, mas a resposta ainda é 401: em
      // auth.service.ts o contador é atualizado antes de a exceção ser lançada.
      // O 403 só aparece na requisição seguinte.
      expectErroDeRegra(await errar(), 401, 'Credenciais inválidas');

      const ate = await relogio.bloqueadoAte(alvo.email);
      expect(ate, 'após a quinta falha o bloqueio deve estar registrado').to.be.instanceOf(Date);
      expect(ate.getTime()).to.be.greaterThan(Date.now());
    });

    it('[US-01/TC06] Nova tentativa durante o período de bloqueio | Negativo | CT04', async function () {
      // Mesmo com a senha correta: o bloqueio é verificado antes da comparação
      // do hash.
      const resposta = await api()
        .post('/auth/login')
        .send({ email: alvo.email, senha: alvo.senha });

      expect403(resposta, 'bloqueio');
    });

    it('[US-01/TC07] Acesso liberado após o término do bloqueio | Borda | CT05', async function () {
      // O bloqueio dura LOCKOUT_MINUTES (15 por padrão). Recuar o relógio
      // gravado é a única forma de verificar a liberação sem esperar de verdade.
      await relogio.expirarBloqueio(alvo.email);

      const resposta = await api()
        .post('/auth/login')
        .send({ email: alvo.email, senha: alvo.senha });

      expect(resposta.status, `corpo: ${JSON.stringify(resposta.body)}`).to.equal(200);
      expect(resposta.body).to.have.property('accessToken').that.is.a('string');

      // O acesso bem-sucedido também limpa o bloqueio.
      expect(await relogio.bloqueadoAte(alvo.email)).to.equal(null);
    });
  });

  // ==========================================================================
  descrever('POST /auth/login — contagem de tentativas @escrita @db', function () {
    it('[US-01/TC08] Contagem de tentativas zerada após acesso bem-sucedido | Borda | CT06', async function () {
      const alvo = await usuarioDescartavel('AVALIADO');
      const errar = () =>
        api().post('/auth/login').send({ email: alvo.email, senha: SENHA_ERRADA });

      for (let i = 0; i < 4; i += 1) await errar();
      expect(await relogio.tentativasFalhas(alvo.email)).to.equal(4);

      const acesso = await api()
        .post('/auth/login')
        .send({ email: alvo.email, senha: alvo.senha });
      expect(acesso.status).to.equal(200);
      expect(await relogio.tentativasFalhas(alvo.email)).to.equal(0);

      // Com o contador zerado, quatro novas falhas não podem bloquear: se a
      // contagem tivesse continuado de 4, a primeira delas já seria a quinta.
      for (let i = 0; i < 4; i += 1) {
        expectErroDeRegra(await errar(), 401, 'Credenciais inválidas');
      }
      expect(await relogio.bloqueadoAte(alvo.email)).to.equal(null);
    });
  });

  // ==========================================================================
  descrever('Middleware de autenticação — sessão deslizante (ADR-017) @escrita', function () {
    let usuario;

    before(async function () {
      usuario = await autenticar(await criarUsuario('AVALIADO'));
    });

    it('[US-01/TC11] Sessão expira após inatividade fora da avaliação | Borda | CT08 @tempo', async function () {
      // Token legitimamente assinado, porém vencido. Ver support/tokens.js para
      // por que a verificação é feita assim e não esperando 30 minutos.
      const vencido = tokens.expirado(usuario);

      const resposta = await como(usuario).comToken(vencido).get('/attempts/available');

      expectErroDeRegra(resposta, 401, 'Sessão expirada. Acesse novamente');
    });

    it('[US-01/TC12] Sessão preservada durante avaliação em andamento | Borda | CT09', async function () {
      const resposta = await como(usuario).semRenovacao().get('/attempts/available');

      expect(resposta.status).to.equal(200);
      expect(resposta.headers, 'toda requisição autenticada renova o token')
        .to.have.property('x-renewed-token');

      // Não comparar o token renovado com o original: mesmo payload emitido no
      // mesmo segundo produz `iat` idêntico e, portanto, um JWT byte a byte
      // igual. O que importa é que o token devolvido autentique.
      const renovado = resposta.headers['x-renewed-token'];
      const seguinte = await como(usuario).comToken(renovado).get('/attempts/available');
      expect(seguinte.status, 'o token renovado deve autenticar').to.equal(200);
    });
  });
});
