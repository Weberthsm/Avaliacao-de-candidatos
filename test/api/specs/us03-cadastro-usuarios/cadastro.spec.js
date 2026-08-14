'use strict';

/**
 * US-03 — Cadastro de usuários
 *
 * Casos de Camada `API` e `Ambas`. O TC11 (feedback por campo no formulário) é
 * de Camada `Web`.
 *
 * Referência: wiki, US03-Cadastro-de-Usuarios.md
 */
const { expect } = require('chai');
const { api, como } = require('../../support/http');
const { descrever } = require('../../support/guardas');
const { admin, criarUsuario, novoAvaliador, SENHA_PADRAO } = require('../../support/factories');
const {
  expectErroDeRegra,
  expectErroDeValidacao,
  expect403,
  expectShape,
  expectSemCredenciais,
} = require('../../support/asserts');
const relogio = require('../../support/relogio');
const { emailUnico, unico } = require('../../support/dados');
const fixtures = require('../../fixtures/us03-validacoes-cadastro.json');

/** Corpo válido mínimo, para as variações de validação partirem de um caso bom. */
function corpoValido(sobrescritas = {}) {
  return {
    nome: `Usuario ${unico()}`,
    email: emailUnico('cadastro'),
    senha: SENHA_PADRAO,
    perfil: 'AVALIADO',
    ...sobrescritas,
  };
}

describe('US-03 — Cadastro de usuários', function () {
  // ==========================================================================
  descrever('POST /users — cadastro válido @escrita', function () {
    let administrador;

    before(async function () {
      administrador = await admin();
    });

    it('[US-03/TC01] Cadastro de avaliador com dados completos | Positivo | CT01, CT05', async function () {
      const corpo = corpoValido({ perfil: 'AVALIADOR', telefone: '(65) 99999-0000' });
      const resposta = await como(administrador).post('/users', corpo);

      expect(resposta.status, `corpo: ${JSON.stringify(resposta.body)}`).to.equal(201);
      expectShape(resposta.body, {
        id: 'string',
        nome: 'string',
        email: 'string',
        perfil: 'string',
        telefone: 'string|null',
        criadoEm: 'string',
      });
      expect(resposta.body).to.include({
        nome: corpo.nome,
        email: corpo.email,
        perfil: 'AVALIADOR',
        telefone: corpo.telefone,
      });
    });

    it('[US-03/TC02] Cadastro de avaliado com dados completos | Positivo | CT01, CT05', async function () {
      const corpo = corpoValido({ perfil: 'AVALIADO', telefone: '(65) 98888-0000' });
      const resposta = await como(administrador).post('/users', corpo);

      expect(resposta.status).to.equal(201);
      expect(resposta.body).to.include({ email: corpo.email, perfil: 'AVALIADO' });
    });

    it('[US-03/TC06] Cadastro de avaliado sem telefone | Borda | CT04', async function () {
      // RN-03.3 — o telefone do avaliado é opcional.
      const corpo = corpoValido({ perfil: 'AVALIADO' });
      expect(corpo).to.not.have.property('telefone');

      const resposta = await como(administrador).post('/users', corpo);

      expect(resposta.status).to.equal(201);
      expect(resposta.body.telefone, 'ausência de telefone é representada por null')
        .to.equal(null);
    });

    it('[US-03/TC09] Senha não retornada na resposta do cadastro | Borda | CT07 @db', async function () {
      const corpo = corpoValido();
      const resposta = await como(administrador).post('/users', corpo);
      expect(resposta.status).to.equal(201);

      expectSemCredenciais(resposta.body);

      // A ausência na resposta não prova armazenamento seguro: o CT07 exige
      // hash persistido. Só o banco responde isso.
      const hash = await relogio.hashDaSenha(corpo.email);
      expect(hash, 'a senha precisa estar persistida como hash').to.be.a('string');
      expect(hash).to.not.equal(corpo.senha);
      expect(hash, 'formato de hash bcrypt').to.match(/^\$2[aby]\$\d{2}\$/);
    });

    it('[US-03/TC10] Primeiro acesso com as credenciais recém-cadastradas | Positivo | CT08', async function () {
      const corpo = corpoValido({ perfil: 'AVALIADOR' });
      const criacao = await como(administrador).post('/users', corpo);
      expect(criacao.status).to.equal(201);

      const acesso = await api()
        .post('/auth/login')
        .send({ email: corpo.email, senha: corpo.senha });

      expect(acesso.status, `corpo: ${JSON.stringify(acesso.body)}`).to.equal(200);
      expect(acesso.body).to.have.property('accessToken').that.is.a('string');
      expect(acesso.body.usuario).to.include({
        id: criacao.body.id,
        email: corpo.email,
        perfil: 'AVALIADOR',
      });
    });
  });

  // ==========================================================================
  descrever('POST /users — validações @escrita', function () {
    let administrador;

    before(async function () {
      administrador = await admin();
    });

    it('[US-03/TC03] Cadastro sem campo obrigatório | Negativo | CT01', async function () {
      // RN-03.1 — nome, e-mail, senha e papel são obrigatórios.
      //
      // O critério de aceitação da US-03 exige, literalmente:
      //     "Então o cadastro é rejeitado
      //      E vejo a mensagem 'Informe todos os campos obrigatórios'"
      //
      // Este teste assere o requisito, não o comportamento observado. Hoje a
      // aplicação devolve uma mensagem por campo e nunca essa frase, então ele
      // FALHA — de propósito. A divergência precisa de decisão: ou a aplicação
      // passa a emitir a mensagem única, ou o critério de aceitação da wiki é
      // corrigido para descrever a validação por campo.
      //
      // Enquanto não houver decisão, este vermelho é o registro do problema.
      for (const caso of fixtures.campoObrigatorio) {
        const corpo = corpoValido();
        for (const campo of caso.remover) delete corpo[campo];

        const resposta = await como(administrador).post('/users', corpo);

        // A rejeição em si funciona.
        expectErroDeValidacao(resposta, caso.esperado);

        // A mensagem exigida pelo critério de aceitação, não.
        const mensagens = [].concat(resposta.body.message);
        expect(
          mensagens,
          `variação "${caso.descricao}": o critério de aceitação da US-03 exige a ` +
            'mensagem "Informe todos os campos obrigatórios"'
        ).to.include('Informe todos os campos obrigatórios');
      }
    });

    it('[US-03/TC04] Cadastro com e-mail em formato inválido | Negativo | CT02', async function () {
      for (const caso of fixtures.emailInvalido) {
        const resposta = await como(administrador).post(
          '/users',
          corpoValido({ email: caso.valor })
        );
        expectErroDeValidacao(resposta, /e-?mail/i);
      }
    });

    it('[US-03/TC05] Cadastro com e-mail já existente | Negativo | CT03', async function () {
      // RN-03.2 — não pode haver dois usuários com o mesmo e-mail.
      const existente = await criarUsuario('AVALIADO');

      const resposta = await como(administrador).post(
        '/users',
        corpoValido({ email: existente.email })
      );

      expectErroDeRegra(resposta, 409, 'Já existe um usuário com este e-mail');
    });

    it('[US-03/TC07] Cadastro com papel inexistente | Negativo | CT05', async function () {
      // RN-03.4 — o papel precisa ser um dos três previstos.
      for (const caso of fixtures.perfilInexistente) {
        const resposta = await como(administrador).post(
          '/users',
          corpoValido({ perfil: caso.valor })
        );
        expectErroDeValidacao(resposta, /perfil/i);
      }
    });
  });

  // ==========================================================================
  descrever('POST /users — permissão @escrita', function () {
    it('[US-03/TC08] Avaliador tenta cadastrar usuário | Permissão | CT06', async function () {
      // CT06 — o cadastro é exclusivo do administrador.
      const avaliador = await novoAvaliador();

      const resposta = await como(avaliador).post('/users', corpoValido());

      expect403(resposta, 'perfil');
    });
  });
});
