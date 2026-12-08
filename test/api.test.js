// Testes da API contra um Postgres de verdade. Use: DATABASE_URL_TESTE=postgres://... npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');

const URL_TESTE = process.env.DATABASE_URL_TESTE;
if (!URL_TESTE) {
  test('API (pulado: defina DATABASE_URL_TESTE)', { skip: true }, () => {});
  return;
}
process.env.DATABASE_URL = URL_TESTE;

const { criarPool, migrar } = require('../src/db');
const { criarApp, sequencia, normalizarCodigo } = require('../src/app');
const { hoje, somarDias } = require('../src/datas');

let pool, servidor, base;
const emails = []; // e-mails "enviados" (o correio de teste só guarda)
const correio = { configurado: true, enviar: async (m) => { emails.push(m); } };

// Um "navegador" simples que guarda o cookie de sessão.
function cliente() {
  let cookie = '';
  async function pedir(metodo, caminho, corpo, extra = {}) {
    const headers = { ...(cookie ? { cookie } : {}), ...(extra.headers || {}) };
    if (metodo !== 'GET' && !extra.semCsrf) headers['x-csrf'] = '1';
    let body;
    if (corpo instanceof FormData) body = corpo;
    else if (corpo !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(corpo); }
    const r = await fetch(base + caminho, { method: metodo, headers, body });
    const sc = r.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    const tipo = r.headers.get('content-type') || '';
    const dados = tipo.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
    return { status: r.status, dados, headers: r.headers };
  }
  return {
    get: (c) => pedir('GET', c),
    post: (c, b, e) => pedir('POST', c, b === undefined ? {} : b, e),
    put: (c, b) => pedir('PUT', c, b),
    del: (c) => pedir('DELETE', c),
    entrar: (usuario, senha) => pedir('POST', '/api/entrar', { usuario, senha }),
  };
}

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50, 1)]);

function formRegistro(campos, { foto = JPEG, miniatura = PNG } = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) if (v != null) f.append(k, String(v));
  if (foto) f.append('foto', new Blob([foto], { type: 'image/jpeg' }), 'foto.jpg');
  if (miniatura) f.append('miniatura', new Blob([miniatura], { type: 'image/png' }), 'mini.png');
  return f;
}

// Registros de dias que já fecharam (pela API só dá hoje e ontem): entram direto no banco.
async function semear(usuario, dia, quantidade, acertos = null) {
  const { rows } = await pool.query(
    `insert into registros (usuario_id, dia, quantidade, acertos, foto, foto_mime, miniatura, miniatura_mime)
     select id, $2, $3, $4, $5, 'image/jpeg', $5, 'image/jpeg' from usuarios where usuario = $1 returning id`,
    [usuario, dia, quantidade, acertos, JPEG]);
  return rows[0].id;
}

const leticia = cliente();
const ana = cliente();
const bruno = cliente();
const HOJE = hoje();
let G, CODIGO; // o grupo criado no primeiro acesso

test.before(async () => {
  const limpar = new Pool({ connectionString: URL_TESTE });
  await limpar.query('drop schema public cascade; create schema public;');
  await limpar.end();
  pool = criarPool();
  await migrar(pool);
  await migrar(pool); // rodar duas vezes não pode quebrar
  servidor = criarApp(pool, { correio }).listen(0);
  base = `http://127.0.0.1:${servidor.address().port}`;
});

test.after(async () => {
  servidor.close();
  await pool.end();
});

test('sequência de dias seguidos', () => {
  const h = '2026-12-08';
  assert.equal(sequencia([], h), 0);
  assert.equal(sequencia(['2026-12-08', '2026-12-07', '2026-12-05'], h), 2);
  assert.equal(sequencia(['2026-12-07', '2026-12-06'], h), 2); // hoje ainda não registrou: conta até ontem
  assert.equal(sequencia(['2026-12-06'], h), 0);
});

test('código de convite aceita minúsculas, espaços e hífen', () => {
  assert.equal(normalizarCodigo('abc-234'), 'ABC234');
  assert.equal(normalizarCodigo(' ab c2 34 '), 'ABC234');
  assert.equal(normalizarCodigo('ABC23'), null);
  assert.equal(normalizarCodigo('ABC230'), null); // 0 não existe nos códigos
});

test('antes do primeiro acesso ninguém se cadastra sozinho', async () => {
  const r = await cliente().post('/api/cadastro', { email: 'apressado@exemplo.com', nome: 'Apressado', usuario: 'apressado', senha: 'senha-forte-9' });
  assert.equal(r.status, 409);
});

test('primeiro acesso cria a administradora (e o primeiro grupo) uma vez só', async () => {
  let r = await leticia.get('/api/eu');
  assert.equal(r.dados.configurado, false);
  r = await leticia.post('/api/primeiro-acesso', { email: 'leticia@exemplo.com', usuario: 'leticia', nome: 'Letícia', senha: 'senha-forte-1', grupo: 'Cursinho' });
  assert.equal(r.status, 200);
  G = r.dados.grupo.id;
  CODIGO = r.dados.grupo.codigo;
  assert.match(CODIGO, /^[A-Z2-9]{6}$/);
  r = await leticia.get('/api/eu');
  assert.equal(r.dados.eu.perfil, 'admin');
  // O primeiro desafio começa hoje e dura 30 dias, sem meta.
  assert.deepEqual(r.dados.grupos.map((g) => `${g.nome}:${g.papel}:${g.membros}:${g.inicio}:${g.fim}:${g.meta}:${g.situacao}`),
    [`Cursinho:dono:1:${HOJE}:${somarDias(HOJE, 29)}:null:andamento`]);
  r = await cliente().post('/api/primeiro-acesso', { email: 'outra@exemplo.com', usuario: 'outra', nome: 'Outra', senha: 'senha-forte-1' });
  assert.equal(r.status, 409);
});

test('pedido sem a proteção CSRF é recusado', async () => {
  const r = await leticia.post('/api/registros', {}, { semCsrf: true });
  assert.equal(r.status, 403);
});

test('administradora cadastra amigos, que precisam trocar a senha', async () => {
  let r = await leticia.post('/api/usuarios', { usuario: 'ana', nome: 'Ana', senha: 'provisoria1', grupo_id: G });
  assert.equal(r.status, 200);
  r = await leticia.post('/api/usuarios', { usuario: 'bruno', nome: 'Bruno', senha: 'provisoria2', grupo_id: G });
  assert.equal(r.status, 200);
  r = await leticia.post('/api/usuarios', { usuario: 'ana', nome: 'Ana 2', senha: 'provisoria1' });
  assert.equal(r.status, 409);

  r = await ana.entrar('ana', 'provisoria1');
  assert.equal(r.status, 200);
  r = await ana.get(`/api/ranking?grupo=${G}`);
  assert.equal(r.dados.codigo, 'trocar_senha');
  r = await ana.post('/api/senha', { atual: 'provisoria1', nova: 'nova-da-ana-1' });
  assert.equal(r.status, 200);
  await bruno.entrar('bruno', 'provisoria2');
  await bruno.post('/api/senha', { atual: 'provisoria2', nova: 'nova-do-bruno' });

  r = await ana.post('/api/usuarios', { usuario: 'zeca', nome: 'Zeca', senha: 'provisoria3' });
  assert.equal(r.status, 403);
});

test('senha errada não entra', async () => {
  const r = await cliente().entrar('ana', 'errada-123');
  assert.equal(r.status, 401);
});

let regAna;
test('registrar questões com foto', async () => {
  let r = await ana.post('/api/registros', formRegistro({ dia: HOJE, quantidade: 40, acertos: 30 }));
  assert.equal(r.status, 200, JSON.stringify(r.dados));
  regAna = r.dados.id;

  await semear('ana', somarDias(HOJE, -3), 20);
  await semear('ana', somarDias(HOJE, -10), 100);

  r = await bruno.post('/api/registros', formRegistro({ dia: HOJE, quantidade: 50, acertos: 45 }));
  assert.equal(r.status, 200);
  r = await leticia.post('/api/registros', formRegistro({ dia: somarDias(HOJE, -1), quantidade: 70 }));
  assert.equal(r.status, 200);
});

test('segunda foto opcional: envia, mostra, troca e tira', async () => {
  const ONTEM = somarDias(HOJE, -1);
  const f = formRegistro({ dia: ONTEM, quantidade: 5 }, { miniatura: null });
  f.append('foto2', new Blob([PNG], { type: 'image/png' }), 'metricas.png');
  let r = await ana.post('/api/registros', f);
  assert.equal(r.status, 200, JSON.stringify(r.dados));
  const id = r.dados.id;
  r = await ana.get(`/api/registros/${id}`);
  assert.equal(r.dados.tem_foto2, true);
  r = await bruno.get(`/api/registros/${id}/foto2`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/png');
  // sem a segunda foto: 404 e tem_foto2 falso
  r = await ana.get(`/api/registros/${regAna}`);
  assert.equal(r.dados.tem_foto2, false);
  assert.equal((await ana.get(`/api/registros/${regAna}/foto2`)).status, 404);
  // arquivo que não é imagem
  const ruim = formRegistro({ dia: ONTEM, quantidade: 5 });
  ruim.append('foto2', new Blob([Buffer.from('texto')]), 'x.txt');
  r = await ana.post('/api/registros', ruim);
  assert.equal(r.status, 400);
  assert.match(r.dados.erro, /segunda foto/);
  // alterar sem mexer mantém; com remover_foto2 tira
  r = await ana.put(`/api/registros/${id}`, formRegistro({ dia: ONTEM, quantidade: 6 }, { foto: null, miniatura: null }));
  assert.equal(r.status, 200);
  assert.equal((await ana.get(`/api/registros/${id}`)).dados.tem_foto2, true);
  r = await ana.put(`/api/registros/${id}`, formRegistro({ dia: ONTEM, quantidade: 6, remover_foto2: 1 }, { foto: null, miniatura: null }));
  assert.equal((await ana.get(`/api/registros/${id}`)).dados.tem_foto2, false);
  assert.equal((await ana.del(`/api/registros/${id}`)).status, 200);
});

test('um check-in por dia, só de hoje ou de ontem', async () => {
  const ONTEM = somarDias(HOJE, -1);
  // A Ana já fez o de hoje: outro no mesmo dia é recusado.
  let r = await ana.post('/api/registros', formRegistro({ dia: HOJE, quantidade: 3 }));
  assert.equal(r.status, 409);
  assert.match(r.dados.erro, /já fez o check-in de hoje/);
  // Dois envios ao mesmo tempo para ontem: só um entra.
  const [a, b] = await Promise.all([1, 2].map(() => ana.post('/api/registros', formRegistro({ dia: ONTEM, quantidade: 3 }))));
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  const idOntem = (a.status === 200 ? a : b).dados.id;
  // Mudar o de ontem para hoje (que já tem) é recusado; manter o dia, não.
  r = await ana.put(`/api/registros/${idOntem}`, formRegistro({ dia: HOJE, quantidade: 4 }, { foto: null, miniatura: null }));
  assert.equal(r.status, 409);
  r = await ana.put(`/api/registros/${idOntem}`, formRegistro({ dia: ONTEM, quantidade: 4 }, { foto: null, miniatura: null }));
  assert.equal(r.status, 200);
  // Registro de um dia que já fechou não se altera (mas ainda se exclui).
  const velho = await semear('ana', somarDias(HOJE, -5), 9);
  r = await ana.put(`/api/registros/${velho}`, formRegistro({ dia: somarDias(HOJE, -5), quantidade: 90 }, { foto: null, miniatura: null }));
  assert.equal(r.status, 403);
  assert.match(r.dados.erro, /já fechou/);
  assert.equal((await ana.del(`/api/registros/${velho}`)).status, 200);
  assert.equal((await ana.del(`/api/registros/${idOntem}`)).status, 200);
});

test('registro inválido é recusado', async () => {
  const casos = [
    [formRegistro({ dia: HOJE, quantidade: 10 }, { foto: null }), /foto/],
    [formRegistro({ dia: HOJE, quantidade: 0 }), /quantas questões/],
    [formRegistro({ dia: HOJE, quantidade: 10, acertos: 11 }), /acertos/],
    [formRegistro({ dia: somarDias(HOJE, 1), quantidade: 10 }), /ainda não chegou/],
    [formRegistro({ dia: somarDias(HOJE, -2), quantidade: 10 }), /hoje ou de ontem/],
    [formRegistro({ dia: HOJE, quantidade: 10 }, { foto: Buffer.from('não é imagem') }), /JPG/],
  ];
  for (const [form, re] of casos) {
    const r = await ana.post('/api/registros', form);
    assert.equal(r.status, 400, JSON.stringify(r.dados));
    assert.match(r.dados.erro, re);
  }
});

test('ranking de 7 dias e do desafio', async () => {
  let r = await ana.get(`/api/ranking?grupo=${G}&periodo=7`);
  assert.equal(r.status, 200);
  const nomes = r.dados.linhas.map((l) => `${l.nome}:${l.questoes}:${l.posicao}`);
  assert.deepEqual(nomes, ['Letícia:70:1', 'Ana:60:2', 'Bruno:50:3']);
  const anaLinha = r.dados.linhas.find((l) => l.nome === 'Ana');
  assert.equal(anaLinha.acertos, 30);
  assert.equal(anaLinha.base_acertos, 40);
  assert.equal(anaLinha.dias, 2);
  assert.equal(anaLinha.hoje, 40);

  // Aba Desafio: do início ao fim do desafio, com a meta total. Só o dono muda as datas e a meta.
  r = await ana.get(`/api/ranking?grupo=${G}&periodo=desafio`);
  assert.deepEqual(r.dados.linhas.map((l) => `${l.nome}:${l.questoes}`), ['Bruno:50', 'Ana:40', 'Letícia:0']);
  assert.equal(r.dados.desafio.nome, 'Cursinho');
  assert.equal(r.dados.meta, null);
  r = await ana.put(`/api/grupos/${G}`, { inicio: somarDias(HOJE, -10) });
  assert.equal(r.status, 403);
  r = await leticia.put(`/api/grupos/${G}`, { inicio: somarDias(HOJE, -10), meta: 1000 });
  assert.equal(r.status, 200);
  r = await bruno.get(`/api/ranking?grupo=${G}`); // sem período: o desafio
  assert.deepEqual(r.dados.linhas.map((l) => `${l.nome}:${l.questoes}`), ['Ana:160', 'Letícia:70', 'Bruno:50']);
  assert.equal(r.dados.total, 280);
  assert.equal(r.dados.meta, 1000);
  assert.equal(r.dados.de, somarDias(HOJE, -10));
  assert.equal(r.dados.ate, somarDias(HOJE, 29));
  assert.equal(r.dados.desafio.situacao, 'andamento');
  for (const ruim of [{ fim: somarDias(HOJE, -11) }, { meta: 0 }, { meta: 'muitas' }, { nome: '' }, { inicio: 'ontem' }]) {
    r = await leticia.put(`/api/grupos/${G}`, ruim);
    assert.equal(r.status, 400, JSON.stringify(ruim));
  }
  r = await leticia.put(`/api/grupos/${G}`, { meta: null });
  assert.equal((await ana.get(`/api/ranking?grupo=${G}&periodo=desafio`)).dados.meta, null);
  await leticia.put(`/api/grupos/${G}`, { meta: 1000 });
  const gDepois = (await ana.get(`/api/grupos/${G}`)).dados;
  assert.equal(gDepois.nome, 'Cursinho'); // o nome não mudou
  assert.equal(gDepois.meta, 1000);
  assert.equal(gDepois.fim, somarDias(HOJE, 29));
  // As abas antigas (30 dias, mês) não existem mais.
  r = await ana.get(`/api/ranking?grupo=${G}&periodo=30`);
  assert.equal(r.status, 400);

  r = await bruno.get(`/api/ranking?grupo=${G}&periodo=999`);
  assert.equal(r.status, 400);
});

test('empate em questões: desempata a % de acertos', async () => {
  // Ana e Bruno com 60 questões nos 7 dias. Ana: 30 acertos em 40 (75%). Bruno: 45 em 50 (90%).
  await bruno.post('/api/registros', formRegistro({ dia: somarDias(HOJE, -1), quantidade: 10 }));
  let r = await ana.get(`/api/ranking?grupo=${G}&periodo=7`);
  assert.deepEqual(r.dados.linhas.map((l) => `${l.nome}:${l.questoes}:${l.posicao}`), ['Letícia:70:1', 'Bruno:60:2', 'Ana:60:3']);
  // Mesma quantidade e mesma % de acertos: dividem a posição.
  const id = (await ana.get('/api/registros?usuario=' + (await ana.get('/api/eu')).dados.eu.id)).dados.registros.find((x) => x.dia === HOJE).id;
  await ana.put(`/api/registros/${id}`, formRegistro({ dia: HOJE, quantidade: 40, acertos: 36 }, { foto: null, miniatura: null }));
  r = await ana.get(`/api/ranking?grupo=${G}&periodo=7`);
  assert.deepEqual(r.dados.linhas.map((l) => `${l.nome}:${l.posicao}`), ['Letícia:1', 'Ana:2', 'Bruno:2']);
  await ana.put(`/api/registros/${id}`, formRegistro({ dia: HOJE, quantidade: 40, acertos: 30 }, { foto: null, miniatura: null }));
});

test('grupos: convite, cadastro, vários grupos e privacidade', async () => {
  const carla = cliente();
  const dani = cliente();
  let r = await cliente().get('/api/convite/ZZZZZZ');
  assert.equal(r.status, 404);
  r = await cliente().get(`/api/convite/${CODIGO.toLowerCase()}`);
  assert.equal(r.dados.nome, 'Cursinho');
  assert.equal(r.dados.membros, 3);

  r = await carla.post('/api/cadastro', { email: 'carla@exemplo.com', codigo: 'ZZZZZZ', nome: 'Carla', usuario: 'carla', senha: 'senha-da-carla' });
  assert.equal(r.status, 400);
  r = await carla.post('/api/cadastro', { email: 'carla@exemplo.com', codigo: `${CODIGO.slice(0, 3)}-${CODIGO.slice(3)}`, nome: 'Carla', usuario: 'ana', senha: 'senha-da-carla' });
  assert.equal(r.status, 409); // usuário já existe
  r = await carla.post('/api/cadastro', { email: 'carla@exemplo.com', codigo: CODIGO, nome: 'Carla', usuario: 'carla', senha: 'senha-da-carla' });
  assert.equal(r.status, 200);
  assert.equal(r.dados.grupo, G);
  r = await carla.get('/api/eu');
  assert.equal(r.dados.eu.perfil, 'participante');
  assert.equal(r.dados.eu.trocar_senha, false);

  // Carla cria um segundo grupo e convida a Dani, que não está no Cursinho.
  r = await carla.post('/api/grupos', { nome: 'Faculdade', fim: somarDias(HOJE, -1) });
  assert.equal(r.status, 400); // o fim não pode ser antes do início (hoje, quando não vem)
  r = await carla.post('/api/grupos', { nome: 'Faculdade', inicio: HOJE, fim: somarDias(HOJE, 5), meta: 600 });
  assert.equal(r.status, 200);
  assert.equal(r.dados.meta, 600);
  const G2 = r.dados.id;
  r = await dani.post('/api/cadastro', { email: 'dani@exemplo.com', codigo: r.dados.codigo, nome: 'Dani', usuario: 'dani', senha: 'senha-da-dani' });
  assert.equal(r.status, 200);
  r = await carla.get('/api/grupos');
  // Os que acabam antes vêm primeiro.
  assert.deepEqual(r.dados.map((g) => `${g.nome}:${g.papel}`), ['Faculdade:dono', 'Cursinho:membro']);

  // As questões da Carla contam nos dois grupos.
  await carla.post('/api/registros', formRegistro({ dia: HOJE, quantidade: 33 }));
  const regDani = (await dani.post('/api/registros', formRegistro({ dia: HOJE, quantidade: 7 }))).dados.id;
  r = await carla.get(`/api/ranking?grupo=${G2}&periodo=7`);
  assert.deepEqual(r.dados.linhas.map((l) => `${l.nome}:${l.questoes}`), ['Carla:33', 'Dani:7']);
  r = await carla.get(`/api/ranking?grupo=${G}&periodo=7`);
  assert.ok(r.dados.linhas.some((l) => l.nome === 'Carla' && l.questoes === 33));
  assert.ok(!r.dados.linhas.some((l) => l.nome === 'Dani'));

  // Dani não vê nada do Cursinho, e o pessoal do Cursinho não vê a Dani.
  const idAna = (await ana.get('/api/eu')).dados.eu.id;
  for (const caminho of [`/api/ranking?grupo=${G}`, `/api/grupos/${G}`, `/api/registros?grupo=${G}`,
    `/api/registros/${regAna}`, `/api/registros/${regAna}/foto`, `/api/registros/${regAna}/miniatura`, `/api/pessoas/${idAna}`]) {
    r = await dani.get(caminho);
    assert.equal(r.status, 404, caminho);
  }
  r = await dani.post(`/api/registros/${regAna}/curtir`);
  assert.equal(r.status, 404);
  r = await dani.get('/api/registros');
  assert.ok(r.dados.registros.every((x) => ['Dani', 'Carla'].includes(x.nome)));
  r = await ana.get(`/api/registros/${regDani}`);
  assert.equal(r.status, 404);
  r = await ana.get('/api/registros');
  assert.ok(!r.dados.registros.some((x) => x.nome === 'Dani'));
  r = await carla.get(`/api/registros/${regDani}`); // a Carla está nos dois grupos e vê os dois
  assert.equal(r.status, 200);

  // No ranking do desafio da Faculdade (de hoje até daqui a 5 dias) entram só a Carla e a Dani.
  r = await carla.get(`/api/ranking?grupo=${G2}&periodo=desafio`);
  assert.deepEqual(r.dados.linhas.map((l) => `${l.nome}:${l.questoes}`), ['Carla:33', 'Dani:7']);
  assert.equal(r.dados.meta, 600);
  r = await carla.put(`/api/grupos/${G}`, { meta: 5 });
  assert.equal(r.status, 403); // no Cursinho a Carla é só participante
  // Desafio que já acabou fica como encerrado e vai para o fim da lista.
  r = await carla.post('/api/grupos', { nome: 'Antigo', inicio: somarDias(HOJE, -20), fim: somarDias(HOJE, -1) });
  const antigo = r.dados.id;
  r = await carla.get('/api/grupos');
  assert.deepEqual(r.dados.map((g) => `${g.nome}:${g.situacao}`), ['Faculdade:andamento', 'Cursinho:andamento', 'Antigo:encerrado']);
  assert.equal((await carla.del(`/api/grupos/${antigo}`)).status, 200);

  // Só o dono renomeia e troca o código; o código antigo para de funcionar.
  r = await ana.put(`/api/grupos/${G}`, { nome: 'Outro' });
  assert.equal(r.status, 403);
  r = await leticia.put(`/api/grupos/${G}`, { nome: 'Cursinho 2027' });
  assert.equal(r.status, 200);
  r = await leticia.post(`/api/grupos/${G}/codigo`);
  assert.notEqual(r.dados.codigo, CODIGO);
  r = await dani.post('/api/grupos/entrar', { codigo: CODIGO });
  assert.equal(r.status, 404);
  CODIGO = (await leticia.get(`/api/grupos/${G}`)).dados.codigo;
  r = await ana.post('/api/grupos/entrar', { codigo: CODIGO });
  assert.equal(r.dados.ja, true);

  // Membro não tira ninguém; dono tira.
  const idDani = (await dani.get('/api/eu')).dados.eu.id;
  const idCarla = (await carla.get('/api/eu')).dados.eu.id;
  r = await dani.del(`/api/grupos/${G2}/membros/${idCarla}`);
  assert.equal(r.status, 403);
  r = await carla.put(`/api/grupos/${G2}/membros/${idCarla}`, { papel: 'membro' });
  assert.equal(r.status, 409); // ficaria sem dono

  // Se a única dona sai, quem sobrou vira dono; se o último sai, o grupo é apagado.
  r = await carla.del(`/api/grupos/${G2}/membros/${idCarla}`);
  assert.equal(r.status, 200);
  r = await dani.get(`/api/grupos/${G2}`);
  assert.equal(r.dados.papel, 'dono');
  assert.deepEqual(r.dados.membros.map((m) => m.nome), ['Dani']);
  r = await dani.del(`/api/grupos/${G2}/membros/${idDani}`);
  assert.equal(r.status, 200);
  const { rows } = await pool.query('select count(*)::int as n from grupos where id = $1', [G2]);
  assert.equal(rows[0].n, 0);

  // Cadastro aberto, sem código: a conta nasce sem grupo e não vê nada de ninguém.
  const eva = cliente();
  r = await eva.post('/api/cadastro', { email: 'eva@exemplo.com', codigo: '', nome: 'Eva', usuario: 'eva', senha: 'senha-da-eva-1' });
  assert.equal(r.status, 200);
  assert.equal(r.dados.grupo, null);
  r = await eva.get('/api/eu');
  assert.deepEqual(r.dados.grupos, []);
  assert.equal(r.dados.eu.perfil, 'participante');
  r = await eva.get('/api/registros');
  assert.deepEqual(r.dados.registros, []);
  r = await eva.get(`/api/pessoas/${idAna}`);
  assert.equal(r.status, 404);
  r = await eva.post('/api/grupos/entrar', { codigo: CODIGO });
  assert.equal(r.status, 200);
  await eva.del(`/api/grupos/${G}/membros/${(await eva.get('/api/eu')).dados.eu.id}`);

  // Carla sai do Cursinho também (para os testes seguintes contarem só Letícia, Ana e Bruno).
  r = await carla.del(`/api/grupos/${G}/membros/${idCarla}`);
  assert.equal(r.status, 200);
  r = await carla.get('/api/eu');
  assert.deepEqual(r.dados.grupos, []);
});

test('foto de perfil: trocar, aparecer para o grupo e tirar', async () => {
  let r = await ana.get('/api/eu');
  assert.equal(r.dados.eu.foto_v, null);
  const idAna = r.dados.eu.id;
  const f = new FormData();
  f.append('foto', new Blob([JPEG], { type: 'image/jpeg' }), 'eu.jpg');
  r = await ana.put('/api/eu/foto', f);
  assert.equal(r.status, 200, JSON.stringify(r.dados));
  const v = r.dados.foto_v;
  assert.ok(v > 0);
  r = await ana.get('/api/eu');
  assert.equal(r.dados.eu.foto_v, v);
  r = await bruno.get(`/api/ranking?grupo=${G}&periodo=7`);
  assert.equal(r.dados.linhas.find((l) => l.nome === 'Ana').foto_v, v);
  assert.equal(r.dados.linhas.find((l) => l.nome === 'Bruno').foto_v, null);
  r = await bruno.get(`/api/usuarios/${idAna}/foto`);
  assert.equal(r.status, 200);
  assert.ok(JPEG.equals(r.dados));
  r = await bruno.get(`/api/registros?grupo=${G}`);
  assert.ok(r.dados.registros.filter((x) => x.nome === 'Ana').every((x) => x.foto_v === v));

  const estranho = cliente(); // conta sem grupo nenhum
  await estranho.post('/api/cadastro', { email: 'fulano@exemplo.com', nome: 'Fulano', usuario: 'fulano', senha: 'senha-do-fulano' });
  r = await estranho.get(`/api/usuarios/${idAna}/foto`);
  assert.equal(r.status, 404);

  const ruim = new FormData();
  ruim.append('foto', new Blob([Buffer.from('não é imagem')]), 'x.jpg');
  r = await ana.put('/api/eu/foto', ruim);
  assert.equal(r.status, 400);

  r = await ana.del('/api/eu/foto');
  assert.equal(r.status, 200);
  r = await bruno.get(`/api/usuarios/${idAna}/foto`);
  assert.equal(r.status, 404);
  r = await ana.get('/api/eu');
  assert.equal(r.dados.eu.foto_v, null);
});

test('mural, fotos e curtidas', async () => {
  let r = await bruno.get(`/api/registros?grupo=${G}`);
  assert.equal(r.status, 200);
  assert.ok(r.dados.registros.length >= 5);
  assert.ok(!('foto' in r.dados.registros[0]));

  r = await bruno.get(`/api/registros/${regAna}/foto`);
  assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.ok(JPEG.equals(r.dados));
  r = await bruno.get(`/api/registros/${regAna}/miniatura`);
  assert.equal(r.headers.get('content-type'), 'image/png');

  r = await bruno.post(`/api/registros/${regAna}/curtir`);
  assert.deepEqual(r.dados, { curtidas: 1, eu_curti: true });
  r = await bruno.post(`/api/registros/${regAna}/curtir`);
  assert.equal(r.dados.curtidas, 1);
  r = await leticia.post(`/api/registros/${regAna}/curtir`);
  assert.equal(r.dados.curtidas, 2);
  r = await bruno.get(`/api/registros/${regAna}`);
  assert.equal(r.dados.eu_curti, true);
  assert.deepEqual(r.dados.quem_curtiu, ['Bruno', 'Letícia']);
  r = await bruno.del(`/api/registros/${regAna}/curtir`);
  assert.deepEqual(r.dados, { curtidas: 1, eu_curti: false });

  r = await bruno.get(`/api/registros?usuario=${(await ana.get('/api/eu')).dados.eu.id}`);
  assert.ok(r.dados.registros.every((x) => x.nome === 'Ana'));
});

test('paginação do mural', async () => {
  for (let i = 0; i < 22; i++) await semear('bruno', somarDias(HOJE, -2 - i), 1);
  let r = await ana.get('/api/registros');
  assert.equal(r.dados.registros.length, 20);
  assert.equal(r.dados.mais, true);
  const ultimo = r.dados.registros[19].id;
  assert.ok(r.dados.proximo);
  const vistos = new Set(r.dados.registros.map((x) => x.id));
  let todos = r.dados.registros;
  r = await ana.get(`/api/registros?antes=${r.dados.proximo}`);
  assert.ok(r.dados.registros.every((x) => !vistos.has(x.id)));
  todos = todos.concat(r.dados.registros);
  // Em ordem do dia estudado (o mais novo primeiro).
  assert.deepEqual(todos.map((x) => x.dia), [...todos.map((x) => x.dia)].sort().reverse());
  assert.ok(ultimo);
  r = await ana.get('/api/registros?antes=99');
  assert.equal(r.status, 400);
  // Feed de um período (como o de um desafio).
  r = await ana.get(`/api/registros?grupo=${G}&de=${somarDias(HOJE, -5)}&ate=${somarDias(HOJE, -1)}`);
  assert.ok(r.dados.registros.length >= 2);
  assert.ok(r.dados.registros.every((x) => x.dia >= somarDias(HOJE, -5) && x.dia <= somarDias(HOJE, -1)));
});

test('só quem registrou altera; quem registrou ou a administradora exclui', async () => {
  let r = await bruno.put(`/api/registros/${regAna}`, { dia: HOJE, quantidade: 999 });
  assert.equal(r.status, 403);
  r = await ana.put(`/api/registros/${regAna}`, { dia: HOJE, quantidade: 45, acertos: 40, observacao: 'Simulado' });
  assert.equal(r.status, 200);
  r = await ana.get(`/api/registros/${regAna}`);
  assert.equal(r.dados.quantidade, 45);
  assert.equal(r.dados.observacao, 'Simulado');
  assert.ok(!('materia' in r.dados)); // a matéria saiu do app
  // Alterar só a foto mantém o resto.
  r = await ana.put(`/api/registros/${regAna}`, formRegistro({ dia: HOJE, quantidade: 45, acertos: 40, observacao: 'Simulado' }, { foto: PNG, miniatura: null }));
  assert.equal(r.status, 200);
  r = await ana.get(`/api/registros/${regAna}/foto`);
  assert.equal(r.headers.get('content-type'), 'image/png');

  r = await bruno.del(`/api/registros/${regAna}`);
  assert.equal(r.status, 403);
  const extra = await semear('bruno', somarDias(HOJE, -40), 5);
  r = await leticia.del(`/api/registros/${extra}`);
  assert.equal(r.status, 200);
  r = await bruno.get(`/api/registros/${extra}`);
  assert.equal(r.status, 404);
});

test('página da pessoa com totais e sequência', async () => {
  const idAna = (await ana.get('/api/eu')).dados.eu.id;
  const r = await bruno.get(`/api/pessoas/${idAna}`);
  assert.equal(r.status, 200);
  assert.equal(r.dados.pessoa.nome, 'Ana');
  assert.equal(r.dados.hoje, 45);
  assert.equal(r.dados.semana, 65);
  assert.equal(r.dados.mes, 165);
  assert.equal(r.dados.total, 165);
  assert.equal(r.dados.sequencia, 1);
  assert.equal(r.dados.melhor_dia.questoes, 100);
});

test('desativar participante tira do ranking e encerra a sessão', async () => {
  const lista = (await leticia.get('/api/usuarios')).dados;
  const b = lista.find((u) => u.usuario === 'bruno');
  let r = await leticia.put(`/api/usuarios/${b.id}`, { nome: 'Bruno', perfil: 'participante', ativo: false });
  assert.equal(r.status, 200);
  r = await bruno.get(`/api/ranking?grupo=${G}`);
  assert.equal(r.status, 401);
  r = await ana.get(`/api/ranking?grupo=${G}&periodo=7`);
  assert.ok(!r.dados.linhas.some((l) => l.nome === 'Bruno'));

  const eu = (await leticia.get('/api/eu')).dados.eu;
  r = await leticia.put(`/api/usuarios/${eu.id}`, { nome: 'Letícia', perfil: 'participante', ativo: true });
  assert.equal(r.status, 409);
});

test('o app e o healthcheck respondem', async () => {
  let r = await fetch(`${base}/healthz`);
  assert.equal(r.status, 200);
  r = await fetch(`${base}/ranking`);
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Study Rats/);
});

test('e-mail: cadastro, entrar com e-mail e esqueci minha senha', async () => {
  const espera = () => new Promise((ok) => setTimeout(ok, 50));
  const tokenDo = (m) => m.texto.match(/nova-senha\?t=([A-Za-z0-9_-]+)/)[1];
  // Cadastro exige e-mail válido e único.
  const gil = cliente();
  let r = await gil.post('/api/cadastro', { nome: 'Gil', usuario: 'gil', senha: 'senha-do-gil-1' });
  assert.equal(r.status, 400);
  r = await gil.post('/api/cadastro', { nome: 'Gil', usuario: 'gil', email: 'gil@', senha: 'senha-do-gil-1' });
  assert.equal(r.status, 400);
  r = await gil.post('/api/cadastro', { nome: 'Gil', usuario: 'gil', email: 'LETICIA@exemplo.com', senha: 'senha-do-gil-1' });
  assert.equal(r.status, 409);
  r = await gil.post('/api/cadastro', { nome: 'Gil Souza', usuario: 'gil', email: ' Gil.Souza@Exemplo.com ', whatsapp: '(83) 99999-1234', senha: 'senha-do-gil-1' });
  assert.equal(r.status, 200);
  r = await gil.get('/api/eu');
  assert.equal(r.dados.eu.email, 'gil.souza@exemplo.com');
  assert.equal(r.dados.eu.whatsapp, '83999991234');
  assert.equal(r.dados.recuperacao, true);

  // Entra com o e-mail (qualquer caixa) ou com o usuário.
  assert.equal((await cliente().entrar('GIL.SOUZA@exemplo.com', 'senha-do-gil-1')).status, 200);
  assert.equal((await cliente().entrar('gil', 'senha-do-gil-1')).status, 200);
  assert.equal((await cliente().entrar('gil.souza@exemplo.com', 'errada-errada')).status, 401);

  // Contato: muda e-mail e WhatsApp; não deixa repetir o de outra pessoa nem ficar sem.
  assert.equal((await gil.put('/api/eu/contato', { email: 'leticia@exemplo.com' })).status, 409);
  assert.equal((await gil.put('/api/eu/contato', { email: '' })).status, 400);
  assert.equal((await gil.put('/api/eu/contato', { email: 'gil@exemplo.com', whatsapp: '123' })).status, 400);
  r = await gil.put('/api/eu/contato', { email: 'gil@exemplo.com', whatsapp: '' });
  assert.equal(r.status, 200);
  assert.equal(r.dados.whatsapp, null);

  // Esqueci: resposta igual para conta que existe e que não existe; só a que existe recebe e-mail.
  emails.length = 0;
  const anonimo = cliente();
  const nada = await anonimo.post('/api/senha/esqueci', { login: 'ninguem@exemplo.com' });
  assert.equal(nada.status, 200);
  r = await anonimo.post('/api/senha/esqueci', { login: 'gil@exemplo.com' });
  assert.deepEqual(r.dados, nada.dados);
  await espera();
  assert.equal(emails.length, 1);
  assert.equal(emails[0].para, 'gil@exemplo.com');
  const token = tokenDo(emails[0]);

  // Link inválido, depois o certo.
  assert.equal((await anonimo.post('/api/senha/conferir', { token: 'xyz' })).status, 400);
  r = await anonimo.post('/api/senha/conferir', { token });
  assert.equal(r.dados.usuario, 'gil');
  assert.equal((await anonimo.post('/api/senha/redefinir', { token, senha: 'curta' })).status, 400);
  r = await anonimo.post('/api/senha/redefinir', { token, senha: 'senha-nova-do-gil' });
  assert.equal(r.status, 200);
  assert.equal((await anonimo.get('/api/eu')).dados.eu.usuario, 'gil'); // já entrou
  assert.equal((await gil.get('/api/eu')).dados.eu, null); // os outros aparelhos saíram
  assert.equal((await cliente().entrar('gil', 'senha-do-gil-1')).status, 401);
  assert.equal((await cliente().entrar('gil', 'senha-nova-do-gil')).status, 200);
  // O link só vale uma vez.
  assert.equal((await cliente().post('/api/senha/redefinir', { token, senha: 'outra-senha-gil' })).status, 400);

  // Link vencido não vale.
  emails.length = 0;
  await cliente().post('/api/senha/esqueci', { login: 'gil' });
  await espera();
  const t2 = tokenDo(emails[0]);
  await pool.query(`update redefinicoes set expira_em = now() - interval '1 minute' where usado_em is null`);
  assert.equal((await cliente().post('/api/senha/redefinir', { token: t2, senha: 'outra-senha-gil' })).status, 400);

  // No máximo 3 pedidos por hora por pessoa (já foram 2 nesta hora).
  emails.length = 0;
  for (let i = 0; i < 3; i++) await cliente().post('/api/senha/esqueci', { login: 'gil' });
  await espera();
  assert.equal(emails.length, 1);
});

test('ícone do desafio: emoji e cor, foto, voltar ao padrão; só o dono troca', async () => {
  // A Letícia é dona do grupo G; a Ana é membro.
  let r = await ana.put(`/api/grupos/${G}/icone`, { emoji: '📚', cor: 'azul' });
  assert.equal(r.status, 403);
  assert.equal((await leticia.put(`/api/grupos/${G}/icone`, { emoji: 'oi', cor: 'azul' })).status, 400);
  assert.equal((await leticia.put(`/api/grupos/${G}/icone`, { emoji: '📚🔥', cor: 'azul' })).status, 400);
  r = await leticia.put(`/api/grupos/${G}/icone`, { emoji: '⚖️', cor: 'cor-inventada' });
  assert.equal(r.status, 200);
  let g = (await ana.get('/api/grupos')).dados.find((x) => x.id === G);
  assert.equal(g.icone_emoji, '⚖️');
  assert.equal(g.icone_cor, 'roxo');
  assert.equal(g.icone_v, null);

  // Foto: troca o emoji; os membros veem, quem é de fora não.
  const f = new FormData();
  f.append('foto', new Blob([JPEG], { type: 'image/jpeg' }), 'icone.jpg');
  r = await leticia.put(`/api/grupos/${G}/icone/foto`, f);
  assert.equal(r.status, 200);
  g = (await ana.get(`/api/grupos/${G}`)).dados;
  assert.equal(g.icone_emoji, null);
  assert.ok(g.icone_v);
  r = await ana.get(`/api/grupos/${G}/icone`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/jpeg');
  const estranho = cliente();
  await estranho.post('/api/cadastro', { email: 'curioso@exemplo.com', nome: 'Curioso', usuario: 'curioso', senha: 'senha-do-curioso' });
  assert.equal((await estranho.get(`/api/grupos/${G}/icone`)).status, 404);

  // Voltar ao padrão.
  assert.equal((await leticia.del(`/api/grupos/${G}/icone`)).status, 200);
  g = (await leticia.get(`/api/grupos/${G}`)).dados;
  assert.equal(g.icone_v, null);
  assert.equal(g.icone_emoji, null);
  assert.equal((await ana.get(`/api/grupos/${G}/icone`)).status, 404);
});

test('ratinhos: ícone do desafio e avatar de quem não usa foto', async () => {
  assert.equal((await leticia.put(`/api/grupos/${G}/icone`, { rato: 'inventado' })).status, 400);
  assert.equal((await leticia.put(`/api/grupos/${G}/icone`, { rato: 'dancante', cor: 'rosa' })).status, 200);
  let g = (await ana.get(`/api/grupos/${G}`)).dados;
  assert.equal(g.icone_rato, 'dancante');
  assert.equal(g.icone_emoji, null);
  assert.equal((await leticia.put(`/api/grupos/${G}/icone`, { emoji: '📚' })).status, 200);
  g = (await ana.get(`/api/grupos/${G}`)).dados;
  assert.equal(g.icone_rato, null);
  assert.equal(g.icone_emoji, '📚');

  // Avatar: o ratinho tira a foto; a foto tira o ratinho; tirar volta às iniciais.
  assert.equal((await ana.put('/api/eu/avatar', { rato: 'xyz' })).status, 400);
  let r = await ana.put('/api/eu/avatar', { rato: 'cafe', cor: 'laranja' });
  assert.equal(r.status, 200);
  let eu = (await ana.get('/api/eu')).dados.eu;
  assert.equal(eu.avatar_rato, 'cafe');
  assert.equal(eu.foto_v, null);
  const membro = (await leticia.get(`/api/grupos/${G}`)).dados.membros.find((m) => m.id === eu.id);
  assert.equal(membro.avatar_rato, 'cafe');
  assert.equal(membro.avatar_cor, 'laranja');
  const f = new FormData();
  f.append('foto', new Blob([JPEG], { type: 'image/jpeg' }), 'perfil.jpg');
  r = await ana.put('/api/eu/foto', f);
  assert.equal(r.status, 200);
  assert.equal(r.dados.avatar_rato, null);
  assert.ok(r.dados.foto_v);
  await ana.put('/api/eu/avatar', { rato: 'feliz' });
  assert.equal((await ana.del('/api/eu/foto')).status, 200);
  eu = (await ana.get('/api/eu')).dados.eu;
  assert.equal(eu.avatar_rato, null);
  assert.equal(eu.foto_v, null);
  // Os desenhos são arquivos do site.
  const svg = await fetch(`${base}/ratos/feliz.svg`);
  assert.equal(svg.status, 200);
  assert.match(svg.headers.get('content-type'), /svg/);
});
