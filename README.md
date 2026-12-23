# node-rate-limiter

Limitador de requisições por IP, janela deslizante, zero dependências.

A ideia: se um mesmo IP chama demais num intervalo curto, as próximas chamadas recebem `429` até a janela andar. Serve pra proteger login, formulário, qualquer rota que não deveria ser martelada.

Escolhi janela deslizante em vez de fixa porque a fixa tem um furo conhecido: com limite de 100/minuto, dá pra mandar 100 às 12:00:59 e mais 100 às 12:01:00 — 200 requisições em 2 segundos sem quebrar regra nenhuma. Na deslizante eu guardo o horário de cada requisição aceita e conto só as que estão dentro da janela. Custa mais memória, mas pra esse tamanho não importa.

## Usando

```js
const { criarRateLimiter } = require('./rateLimiter');

const limiter = criarRateLimiter({ limite: 100, janelaMs: 60_000 });

// http puro
const server = http.createServer((req, res) => {
  limiter.middleware(req, res, () => {
    // sua rota aqui
  });
});

// ou Express, o formato é o mesmo
app.use(limiter.middleware);
```

Toda resposta leva os headers `X-RateLimit-Limit`, `X-RateLimit-Remaining` e `X-RateLimit-Reset`. Quando bloqueia, vai junto o `Retry-After` (em segundos), que é o header padrão pra isso.

Tem um servidor de exemplo com limite de 5/minuto, baixo de propósito:

```bash
node server.js
# chama http://localhost:3001 umas 6 vezes seguidas e vê o 429
```

## Teste

```bash
node test.js
```

O relógio é injetável (`criarRateLimiter({ agora: () => tempo })`), então o teste avança o tempo na mão e confere o bloqueio e a liberação sem esperar 10 segundos de verdade. Também cobre IP separado não sendo afetado e configuração inválida falhando na criação.

## O que ele não faz

- Estado fica em memória, num `Map`. Se rodar mais de uma instância do servidor, cada uma conta separado — em produção isso pediria Redis ou algo compartilhado.
- Atrás de proxy/CDN, o IP que chega é o do proxy, não o do cliente. Aí precisa ler `X-Forwarded-For` com cuidado (só confiando no proxy que você controla, senão qualquer um forja o header e escapa do limite). Não implementei isso aqui.
- IP que nunca mais volta ficaria no `Map` pra sempre, por isso existe o `limparExpirados()` — no exemplo eu chamo a cada minuto com `setInterval`.
