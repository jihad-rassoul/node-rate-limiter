'use strict';

// Exemplo de uso: 5 requisições por minuto por IP.
// Baixei o limite de propósito pra dar pra ver o 429 na mão, sem script.

const http = require('http');
const { criarRateLimiter } = require('./rateLimiter');

const limiter = criarRateLimiter({ limite: 5, janelaMs: 60_000 });

// limpa IPs velhos a cada minuto; unref pra não segurar o processo vivo
setInterval(() => limiter.limparExpirados(), 60_000).unref();

const server = http.createServer((req, res) => {
  limiter.middleware(req, res, () => {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, mensagem: 'passou pelo limitador' }));
  });
});

if (require.main === module) {
  const porta = Number(process.env.PORT) || 3001;
  server.listen(porta, () => {
    console.log(`http://localhost:${porta} - tenta chamar 6 vezes seguidas`);
  });
}

module.exports = { server };
