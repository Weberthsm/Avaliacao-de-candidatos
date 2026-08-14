'use strict';

/**
 * Forja de tokens para os cenários de sessão.
 *
 * Caixa-cinza declarada: a suíte conhece o `JWT_SECRET` porque é ela quem o
 * define ao subir a aplicação nos modos gerenciados. Isso permite produzir um
 * token legitimamente assinado e já vencido.
 *
 * Por que não é possível de outro jeito: a janela de inatividade é de 30 minutos
 * e desliza a cada requisição (ADR-017). Verificar a expiração por caixa-preta
 * exigiria manter a suíte parada meia hora.
 *
 * O que isso NÃO cobre: que `JWT_EXPIRES_IN=30m` chegue corretamente ao ambiente
 * de produção. Isso é responsabilidade de configuração, não desta suíte.
 *
 * Indisponível em ambientes remotos — os testes que usam este módulo exigem a
 * capacidade `tempo` e são pulados lá.
 */
const jwt = require('jsonwebtoken');
const { ctx } = require('../setup/contexto');

function segredo() {
  const s = ctx().jwtSecret;
  if (!s) {
    throw new Error(
      'O segredo JWT não está disponível neste ambiente. O teste deveria estar ' +
        'marcado com @tempo para ser pulado quando a suíte não controla a aplicação.'
    );
  }
  return s;
}

function payloadDe(ator) {
  return {
    sub: ator.id || 'id-inexistente',
    email: ator.email || 'ninguem@avaliacao.test',
    perfil: ator.perfil || 'AVALIADO',
    nome: ator.nome || 'Sem nome',
  };
}

/** Token de acesso válido mas já vencido. */
function expirado(ator) {
  return jwt.sign(payloadDe(ator), segredo(), { expiresIn: '-10s' });
}

/** Token de acesso válido, com a janela que se quiser. */
function valido(ator, janela = '30m') {
  return jwt.sign(payloadDe(ator), segredo(), { expiresIn: janela });
}

/** Token bem formado, porém assinado com outro segredo. */
function assinaturaInvalida(ator) {
  return jwt.sign(payloadDe(ator), 'segredo-que-a-aplicacao-desconhece', {
    expiresIn: '30m',
  });
}

/** Lê o payload sem verificar a assinatura. */
function decodificar(token) {
  return jwt.decode(token);
}

module.exports = { expirado, valido, assinaturaInvalida, decodificar };
