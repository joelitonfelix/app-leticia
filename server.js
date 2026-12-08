const { criarPool, migrar } = require('./src/db');
const { criarApp } = require('./src/app');

async function iniciar() {
  const pool = criarPool();
  await migrar(pool);
  const app = criarApp(pool);
  const porta = Number(process.env.PORT) || 3000;
  const servidor = app.listen(porta, () => console.log(`App Letícia no ar na porta ${porta}.`));

  // Limpa sessões vencidas uma vez por hora.
  const relogio = setInterval(() => {
    pool.query('delete from sessoes where expira_em < now()').catch((e) => console.error('Erro ao limpar sessões:', e));
  }, 3600000);

  const encerrar = () => {
    clearInterval(relogio);
    servidor.close(() => pool.end().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 8000).unref();
  };
  process.on('SIGTERM', encerrar);
  process.on('SIGINT', encerrar);
}

iniciar().catch((e) => {
  console.error('Não foi possível iniciar:', e);
  process.exit(1);
});
