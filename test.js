'use strict';

// Teste da lógica com relógio falso: avanço o tempo na mão em vez de esperar.

const assert = require('node:assert');
const { criarRateLimiter } = require('./rateLimiter');

let tempo = 1_000_000;
const agora = () => tempo;

const limiter = criarRateLimiter({ limite: 3, janelaMs: 10_000, agora });

// as 3 primeiras passam, e o "restantes" desce
assert.strictEqual(limiter.verificar('1.2.3.4').permitido, true);
assert.strictEqual(limiter.verificar('1.2.3.4').restantes, 1);
assert.strictEqual(limiter.verificar('1.2.3.4').restantes, 0);

// a quarta bloqueia e diz quando tentar de novo
const bloqueado = limiter.verificar('1.2.3.4');
assert.strictEqual(bloqueado.permitido, false);
assert.ok(bloqueado.retryAfterMs > 0 && bloqueado.retryAfterMs <= 10_000);

// outro IP não é afetado
assert.strictEqual(limiter.verificar('5.6.7.8').permitido, true);

// ainda dentro da janela: continua bloqueado
tempo += 5_000;
assert.strictEqual(limiter.verificar('1.2.3.4').permitido, false);

// passou a janela: libera de novo (janela deslizante, os registros velhos caem)
tempo += 5_001;
assert.strictEqual(limiter.verificar('1.2.3.4').permitido, true);

// configuração inválida tem que falhar na criação, não no meio do uso
assert.throws(() => criarRateLimiter({ limite: 0 }));
assert.throws(() => criarRateLimiter({ janelaMs: -1 }));

// limpeza remove quem já expirou e não quebra quem está ativo
tempo += 60_000;
limiter.limparExpirados();
assert.strictEqual(limiter.verificar('1.2.3.4').restantes, 2);

console.log('ok - rate limiter passou nos testes');
