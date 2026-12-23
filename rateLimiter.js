'use strict';

// Limitador por IP com janela deslizante: guardo o horário de cada
// requisição aceita e conto quantas caem dentro da janela.
// É mais justo que janela fixa (não libera o dobro na virada do minuto),
// mas gasta mais memória — pra esse tamanho, tudo bem.
//
// O relógio é injetável (opção `agora`) pra conseguir testar a
// expiração da janela sem esperar de verdade.

function criarRateLimiter(opcoes = {}) {
  const limite = opcoes.limite ?? 100;
  const janelaMs = opcoes.janelaMs ?? 60_000;
  const agora = opcoes.agora ?? Date.now;

  if (!Number.isInteger(limite) || limite <= 0) {
    throw new Error('limite precisa ser um inteiro positivo');
  }
  if (!(janelaMs > 0)) {
    throw new Error('janelaMs precisa ser positivo');
  }

  const historico = new Map(); // ip -> array de timestamps

  // Devolve { permitido, restantes, resetEmMs, retryAfterMs }
  function verificar(ip) {
    const t = agora();
    const inicioJanela = t - janelaMs;

    let registros = historico.get(ip) || [];
    registros = registros.filter((ts) => ts > inicioJanela);

    if (registros.length >= limite) {
      historico.set(ip, registros);
      const maisAntigo = registros[0];
      return {
        permitido: false,
        restantes: 0,
        resetEmMs: maisAntigo + janelaMs,
        retryAfterMs: maisAntigo + janelaMs - t,
      };
    }

    registros.push(t);
    historico.set(ip, registros);
    return {
      permitido: true,
      restantes: limite - registros.length,
      resetEmMs: registros[0] + janelaMs,
      retryAfterMs: 0,
    };
  }

  // Sem isso o Map só cresce: IP que nunca mais volta fica guardado pra sempre.
  // Chamo de tempos em tempos no servidor de exemplo; aqui só exponho a função.
  function limparExpirados() {
    const inicioJanela = agora() - janelaMs;
    for (const [ip, registros] of historico) {
      const validos = registros.filter((ts) => ts > inicioJanela);
      if (validos.length === 0) historico.delete(ip);
      else historico.set(ip, validos);
    }
  }

  // Middleware no formato (req, res, next), compatível com Express
  // e também usável no http puro (ver server.js).
  function middleware(req, res, next) {
    const ip = req.ip || req.socket?.remoteAddress || 'desconhecido';
    const resultado = verificar(ip);

    res.setHeader('X-RateLimit-Limit', String(limite));
    res.setHeader('X-RateLimit-Remaining', String(resultado.restantes));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(resultado.resetEmMs / 1000)));

    if (!resultado.permitido) {
      res.setHeader('Retry-After', String(Math.ceil(resultado.retryAfterMs / 1000)));
      res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ erro: 'muitas requisições, tente de novo em instantes' }));
      return;
    }

    next();
  }

  return { verificar, limparExpirados, middleware, limite, janelaMs };
}

module.exports = { criarRateLimiter };
