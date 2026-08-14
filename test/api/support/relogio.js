'use strict';

/**
 * Manipulação de tempo.
 *
 * Por que não `sinon.useFakeTimers`: o sinon substitui `Date` e `setTimeout` no
 * processo em que é chamado — o do Mocha. O relógio que decide o resultado dos
 * testes é o `new Date()` de dentro dos serviços da aplicação, em outro processo
 * (e, em homologação, em outra máquina). Fake timers seriam inócuos aqui. Só
 * funcionariam com a aplicação instanciada em memória, que é justamente o que a
 * abordagem black-box descarta.
 *
 * O que funciona: recuar o relógio que está gravado no banco. Estado temporal
 * que mora em coluna pode ser reescrito; o resto se resolve medindo diferenças
 * entre leituras.
 *
 * Toda função aqui exige a capacidade `banco` — marque o teste com @db.
 */
const sql = require('../ambiente/sql');

/**
 * Encerra o bloqueio de acesso de um usuário, recuando `bloqueado_ate`.
 *
 * A alternativa seria esperar LOCKOUT_MINUTES (15 por padrão) de relógio real.
 * Usado por US-01 TC07 — "acesso liberado após o término do bloqueio".
 */
async function expirarBloqueio(email) {
  const afetadas = await sql.executar(
    `UPDATE usuarios
        SET bloqueado_ate = now() - interval '1 minute'
      WHERE email = $1`,
    [email]
  );
  if (afetadas !== 1) {
    throw new Error(`expirarBloqueio: nenhum usuário com o e-mail ${email}`);
  }
}

/** Bloqueia um usuário por N minutos, sem gastar tentativas de acesso. */
async function bloquearUsuario(email, minutos = 15) {
  const afetadas = await sql.executar(
    `UPDATE usuarios
        SET bloqueado_ate = now() + ($2 * interval '1 minute'),
            tentativas_falhas = 0
      WHERE email = $1`,
    [email, minutos]
  );
  if (afetadas !== 1) {
    throw new Error(`bloquearUsuario: nenhum usuário com o e-mail ${email}`);
  }
}

/**
 * Envelhece uma tentativa, recuando `iniciado_em`.
 *
 * O encerramento por tempo na aplicação é preguiçoso (ADR-015): não há
 * agendador, e a expiração só se materializa quando alguém acessa ou responde a
 * tentativa vencida. Depois de envelhecer, o teste precisa TOCAR a tentativa
 * para que o efeito apareça.
 */
async function envelhecerTentativa(tentativaId, minutos) {
  const afetadas = await sql.executar(
    `UPDATE tentativas
        SET iniciado_em = iniciado_em - ($2 * interval '1 minute')
      WHERE id = $1`,
    [tentativaId, minutos]
  );
  if (afetadas !== 1) {
    throw new Error(`envelhecerTentativa: nenhuma tentativa com o id ${tentativaId}`);
  }
}

/** Contador de tentativas de acesso do usuário, como está no banco. */
async function tentativasFalhas(email) {
  return sql.escalar('SELECT tentativas_falhas FROM usuarios WHERE email = $1', [email]);
}

/** Instante do fim do bloqueio, ou null. */
async function bloqueadoAte(email) {
  return sql.escalar('SELECT bloqueado_ate FROM usuarios WHERE email = $1', [email]);
}

/** Hash da senha — para provar que a credencial não é armazenada em texto puro. */
async function hashDaSenha(email) {
  return sql.escalar('SELECT senha_hash FROM usuarios WHERE email = $1', [email]);
}

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = {
  expirarBloqueio,
  bloquearUsuario,
  envelhecerTentativa,
  tentativasFalhas,
  bloqueadoAte,
  hashDaSenha,
  esperar,
};
