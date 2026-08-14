'use strict';

/**
 * Consultas de verificação — para o que a API não expõe.
 *
 * Alguns critérios de aceitação falam de estado que nenhuma resposta HTTP
 * mostra: "nenhuma alternativa órfã permanece no sistema" é o exemplo típico.
 * Depois de excluir uma pergunta, a API responde apenas `{ mensagem }`; se as
 * alternativas ficaram para trás, só o banco conta.
 *
 * Este módulo é só para VERIFICAR. Criação de massa é sempre por HTTP — ver
 * support/factories.js. Manipulação de tempo fica em support/relogio.js.
 *
 * Exige a capacidade `banco`: marque os testes que usam este módulo com @db.
 */
const sql = require('../ambiente/sql');

/** Quantas alternativas existem para uma pergunta. */
async function contarAlternativas(perguntaId) {
  return sql.escalar('SELECT count(*)::int FROM alternativas WHERE pergunta_id = $1', [
    perguntaId,
  ]);
}

/** Alternativas de uma pergunta, na ordem de criação. */
async function alternativasDe(perguntaId) {
  return sql.consultar(
    'SELECT id, texto, correta FROM alternativas WHERE pergunta_id = $1 ORDER BY texto',
    [perguntaId]
  );
}

/** A pergunta ainda existe no banco? */
async function perguntaExiste(perguntaId) {
  const total = await sql.escalar('SELECT count(*)::int FROM perguntas WHERE id = $1', [
    perguntaId,
  ]);
  return total === 1;
}

/**
 * Alternativas sem pergunta correspondente, em todo o banco.
 *
 * Deve ser sempre zero. A verificação é global de propósito: uma exclusão pode
 * deixar órfãs de outra pergunta que não a do teste.
 */
async function alternativasOrfas() {
  return sql.escalar(
    `SELECT count(*)::int
       FROM alternativas a
       LEFT JOIN perguntas p ON p.id = a.pergunta_id
      WHERE p.id IS NULL`
  );
}

/** Quantos processos usam uma pergunta. */
async function vinculosDaPergunta(perguntaId) {
  return sql.escalar(
    'SELECT count(*)::int FROM processo_perguntas WHERE pergunta_id = $1',
    [perguntaId]
  );
}

/**
 * Registros de saída de janela gravados perto do instante atual.
 *
 * A comparação de horário acontece DENTRO do banco, e contra
 * `now() AT TIME ZONE 'UTC'` — não contra o relógio do processo de teste.
 *
 * Motivo: as colunas de data são `TIMESTAMP(3)` **sem** fuso, e o Prisma grava
 * nelas o horário em UTC. Duas armadilhas decorrem disso:
 *
 *  - ler a coluna pelo driver `pg` devolve um `Date` interpretado como horário
 *    local, o que desloca o valor pelo offset da máquina (três horas, no fuso
 *    de São Paulo);
 *  - comparar a coluna com o `now()` do banco também erra, porque `now()`
 *    respeita o fuso da sessão enquanto o dado está em UTC.
 *
 * Converter o `now()` para UTC coloca os dois lados no mesmo referencial e
 * torna a verificação independente do fuso de quem roda os testes.
 * Ver ACHADOS.md.
 */
async function saidasRegistradasAgora(tentativaId, janelaSegundos = 60) {
  return sql.escalar(
    `SELECT count(*)::int
       FROM log_aba_saidas
      WHERE tentativa_id = $1
        AND ocorrido_em BETWEEN (now() AT TIME ZONE 'UTC') - ($2 * interval '1 second')
                            AND (now() AT TIME ZONE 'UTC') + ($2 * interval '1 second')`,
    [tentativaId, janelaSegundos]
  );
}

/** Total de saídas de janela de uma tentativa. */
async function totalDeSaidas(tentativaId) {
  return sql.escalar(
    'SELECT count(*)::int FROM log_aba_saidas WHERE tentativa_id = $1',
    [tentativaId]
  );
}

module.exports = {
  contarAlternativas,
  alternativasDe,
  perguntaExiste,
  alternativasOrfas,
  vinculosDaPergunta,
  saidasRegistradasAgora,
  totalDeSaidas,
};
