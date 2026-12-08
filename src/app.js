const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const multer = require('multer');

const auth = require('./auth');
const { transacao } = require('./db');
const { dataValida, somarDias, hoje } = require('./datas');
const { criarCorreio } = require('./correio');

const PERFIS = { admin: 'Administrador', participante: 'Participante' };
const MAX_QUESTOES = 2000; // por registro
const DIAS_PARA_TRAS = 1; // só dá para registrar (e alterar) as questões de hoje e de ontem
const MAX_FOTO = 8 * 1024 * 1024;
const MAX_MINIATURA = 1024 * 1024;
const POR_PAGINA = 20;
const MAX_FOTO_PERFIL = 2 * 1024 * 1024;
// Versão da foto de perfil (para o endereço da imagem); null quando a pessoa não tem foto.
const FOTO_V = (t) => `(extract(epoch from ${t}.foto_em) * 1000)::bigint as foto_v, ${t}.avatar_rato, ${t}.avatar_cor`;
// Ratinhos desenhados (public/ratos/<nome>.svg), para o ícone do desafio e o avatar.
const RATOS = ['estudioso', 'feliz', 'rindo', 'apaixonado', 'dancante', 'descolado', 'campeao', 'maromba', 'cafe', 'preguicoso', 'dormindo', 'confuso', 'chocado', 'nervoso', 'triste', 'bravo', 'doente', 'astronauta'];
const MAX_GRUPOS = 30; // desafios por pessoa
const DURACAO_PADRAO = 30; // dias de um desafio novo, quando não vêm as datas
// Códigos de convite: 6 letras e números, sem os que se confundem (0/O, 1/I/L).
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const TAM_CODIGO = 6;
const REDEFINICAO_MIN = 60; // validade do link de "esqueci minha senha"
const MAX_PEDIDOS_HORA = 3; // pedidos de redefinição por pessoa por hora

class Erro extends Error {
  constructor(status, mensagem, codigo) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
  }
}

// ---------- validação ----------
function texto(v, { max = 200, obrigatorio = false, nome = 'campo' } = {}) {
  const s = v == null ? '' : String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
  if (!s) {
    if (obrigatorio) throw new Erro(400, `Preencha ${nome}.`);
    return null;
  }
  if (s.length > max) throw new Erro(400, `${nome[0].toUpperCase() + nome.slice(1)} pode ter no máximo ${max} caracteres.`);
  return s;
}

function data(v, nome = 'a data') {
  if (!dataValida(v)) throw new Erro(400, `Informe ${nome} corretamente.`);
  return v;
}

// E-mail: minúsculo, sem espaços. Devolve null quando vazio e não obrigatório.
function email(v, obrigatorio = true) {
  const s = v == null ? '' : String(v).trim().toLowerCase();
  if (!s) {
    if (obrigatorio) throw new Erro(400, 'Informe seu e-mail.');
    return null;
  }
  if (s.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) throw new Erro(400, 'Esse e-mail não parece certo. Confira, por favor.');
  return s;
}

// WhatsApp: só os números, com DDD (e DDI, opcional). Opcional.
function whatsapp(v) {
  const s = v == null ? '' : String(v).replace(/\D/g, '');
  if (!s) return null;
  if (s.length < 10 || s.length > 15) throw new Erro(400, 'Informe o WhatsApp com DDD, por exemplo (83) 99999-9999.');
  return s;
}

// Erro de e-mail repetido (índice único usuarios_email).
function emailRepetido(e) {
  if (e && e.code === '23505' && String(e.constraint || '').includes('email')) throw new Erro(409, 'Esse e-mail já está em uso por outra conta.');
  throw e;
}

function inteiro(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Erro(404, 'Não encontrado.');
  return n;
}

function quantidade(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Erro(400, 'Informe quantas questões você fez (um número maior que zero).');
  if (n > MAX_QUESTOES) throw new Erro(400, `O máximo por registro é ${MAX_QUESTOES} questões.`);
  return n;
}

function acertos(v, qtd) {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Erro(400, 'Informe os acertos como um número inteiro.');
  if (n > qtd) throw new Erro(400, 'Os acertos não podem passar da quantidade de questões.');
  return n;
}

function diaDoRegistro(v) {
  const d = data(v, 'o dia');
  const h = hoje();
  if (d > h) throw new Erro(400, 'Não dá para registrar questões de um dia que ainda não chegou.');
  if (d < somarDias(h, -DIAS_PARA_TRAS)) throw new Erro(400, 'Só dá para registrar as questões de hoje ou de ontem.');
  return d;
}

// Descobre o tipo da imagem pelo conteúdo (não confia no nome nem no que o navegador diz).
function tipoDaImagem(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

// Sequência de dias seguidos com questões, contando até hoje (ou até ontem, se hoje ainda não registrou).
function sequencia(diasDesc, h) {
  const set = new Set(diasDesc);
  let d = set.has(h) ? h : somarDias(h, -1);
  let n = 0;
  while (set.has(d)) { n += 1; d = somarDias(d, -1); }
  return n;
}

function gerarCodigo() {
  let c = '';
  for (let i = 0; i < TAM_CODIGO; i++) c += ALFABETO[crypto.randomInt(ALFABETO.length)];
  return c;
}
// Aceita o código com espaços, hífen ou letras minúsculas.
function normalizarCodigo(v) {
  const c = String(v || '').toUpperCase().replace(/[\s-]/g, '').slice(0, 20);
  if (c.length !== TAM_CODIGO || [...c].some((x) => !ALFABETO.includes(x))) return null;
  return c;
}

// Só aparece para mim o que é meu ou de quem está em algum grupo comigo. $1 é sempre o meu id.
const VISIVEL = (coluna) => `(${coluna} = $1 or exists(
  select 1 from membros m1 join membros m2 on m2.grupo_id = m1.grupo_id
   where m1.usuario_id = $1 and m2.usuario_id = ${coluna}))`;

// Os desafios: cada um tem nome, código de convite, início, fim, meta total (opcional) e participantes.
// No banco, a tabela continua se chamando grupos. $2 é o dia de hoje.
const SITUACAO = (t) => `case when $2::date < ${t}.inicio then 'futuro' when $2::date > ${t}.fim then 'encerrado' else 'andamento' end as situacao`;
// Ícone do desafio: emoji e cor, e a versão da foto (null quando não tem foto).
const ICONE = (t) => `${t}.icone_emoji, ${t}.icone_rato, ${t}.icone_cor, case when ${t}.icone is not null then (extract(epoch from ${t}.icone_em) * 1000)::bigint end as icone_v`;
const CORES_ICONE = ['roxo', 'azul', 'verde', 'amarelo', 'laranja', 'rosa', 'vermelho', 'cinza'];
const MAX_ICONE = 1024 * 1024;

const SELECT_GRUPOS = `
  select g.id, g.nome, g.codigo, g.inicio, g.fim, g.meta, ${SITUACAO('g')}, m.papel, ${ICONE('g')},
         (select count(*) from membros x join usuarios u on u.id = x.usuario_id where x.grupo_id = g.id and u.ativo) as membros
    from membros m join grupos g on g.id = m.grupo_id
   where m.usuario_id = $1
   order by (case when $2::date between g.inicio and g.fim then 0 when $2::date < g.inicio then 1 else 2 end),
            (case when $2::date <= g.fim then g.fim end), g.fim desc, g.id desc`;

const SELECT_REGISTRO = `
  select r.id, r.usuario_id, u.nome, ${FOTO_V('u')}, r.dia, r.quantidade, r.acertos, r.observacao, (r.foto2 is not null) as tem_foto2,
         r.criado_em, r.atualizado_em,
         (select count(*) from curtidas c where c.registro_id = r.id) as curtidas,
         exists(select 1 from curtidas c where c.registro_id = r.id and c.usuario_id = $1) as eu_curti
    from registros r join usuarios u on u.id = r.usuario_id`;

function criarApp(pool, { correio = criarCorreio() } = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        workerSrc: ["'self'"],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'same-origin' },
  }));
  app.use(compression());

  // Quem chegar por http é levado para https (na Railway o endereço público sempre tem https).
  app.use((req, res, next) => {
    if (req.get('x-forwarded-proto') === 'http' && req.method === 'GET') return res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
    next();
  });

  app.get('/healthz', async (req, res) => {
    await pool.query('select 1');
    res.json({ ok: true });
  });

  const api = express.Router();
  api.use(express.json({ limit: '100kb' }));
  api.use((req, res, next) => {
    if (req.body === undefined) req.body = {};
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      // Proteção contra envio forjado a partir de outros sites.
      if (req.get('x-csrf') !== '1') return next(new Erro(403, 'Pedido recusado.'));
      const origem = req.get('origin');
      if (origem) {
        let host;
        try { host = new URL(origem).host; } catch { host = null; }
        if (host !== req.get('host')) return next(new Erro(403, 'Pedido recusado.'));
      }
    }
    next();
  });

  const limiteLogin = auth.criarLimitador({ max: 30, janelaMs: 15 * 60000 });

  // ---------- acesso ----------
  api.get('/eu', async (req, res) => {
    const eu = await auth.usuarioDaSessao(pool, req, res);
    let configurado = true;
    let grupos = [];
    if (!eu) {
      const { rows } = await pool.query('select exists(select 1 from usuarios) as tem');
      configurado = rows[0].tem;
    } else {
      grupos = (await pool.query(SELECT_GRUPOS, [eu.id, hoje()])).rows;
    }
    res.json({ configurado, eu, grupos, recuperacao: correio.configurado, hoje: hoje(), senhaMin: auth.SENHA_MIN, perfis: PERFIS, diasParaTras: DIAS_PARA_TRAS, maxQuestoes: MAX_QUESTOES });
  });

  // Cria um desafio com um código de convite novo e põe a pessoa como dona.
  async function criarGrupo(c, d, donoId) {
    for (let tentativa = 0; tentativa < 10; tentativa++) {
      const codigo = gerarCodigo();
      const { rows } = await c.query(
        `insert into grupos (nome, codigo, criado_por, inicio, fim, meta) values ($1,$2,$3,$4,$5,$6)
         on conflict (codigo) do nothing returning id, codigo, inicio, fim, meta`,
        [d.nome, codigo, donoId, d.inicio, d.fim, d.meta],
      );
      if (rows[0]) {
        await c.query(`insert into membros (grupo_id, usuario_id, papel) values ($1,$2,'dono')`, [rows[0].id, donoId]);
        return rows[0];
      }
    }
    throw new Error('Não foi possível gerar um código de convite.');
  }

  const nomeGrupo = (v, obrigatorio = true) => texto(v, { max: 60, obrigatorio, nome: 'o nome do desafio' });
  // Nome, início, fim e meta do desafio. "atual": os valores de agora (na alteração, muda só o que veio).
  function lerDesafio(b, atual = null) {
    const tem = (k) => !atual || k in b;
    const h = hoje();
    const nome = tem('nome') ? nomeGrupo(b.nome) : atual.nome;
    const inicio = tem('inicio') ? (b.inicio ? data(b.inicio, 'o início') : h) : atual.inicio;
    const fim = tem('fim') ? (b.fim ? data(b.fim, 'o fim') : somarDias(inicio, DURACAO_PADRAO - 1)) : atual.fim;
    if (fim < inicio) throw new Erro(400, 'O fim do desafio precisa ser depois do início.');
    if (fim > somarDias(inicio, 3660)) throw new Erro(400, 'O desafio pode durar até 10 anos.');
    let meta = atual ? atual.meta : null;
    if (tem('meta')) {
      meta = null;
      if (b.meta != null && b.meta !== '') {
        meta = Number(b.meta);
        if (!Number.isInteger(meta) || meta <= 0 || meta > 10_000_000) throw new Erro(400, 'A meta precisa ser um número inteiro maior que zero.');
      }
    }
    return { nome, inicio, fim, meta };
  }


  // Primeiro acesso: cria o administrador. Só funciona enquanto não existir nenhum usuário.
  api.post('/primeiro-acesso', async (req, res) => {
    if (!limiteLogin.permitido(req.ip)) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos.');
    const usuario = auth.normalizarUsuario(req.body.usuario);
    const nome = texto(req.body.nome, { max: 80, obrigatorio: true, nome: 'o nome' });
    const grupo = nomeGrupo(req.body.grupo, false);
    const mail = email(req.body.email);
    const zap = whatsapp(req.body.whatsapp);
    const e = auth.validarUsuario(usuario) || auth.validarSenha(req.body.senha, usuario);
    if (e) throw new Erro(400, e);
    const hash = await auth.gerarHash(req.body.senha);
    const r = await transacao(pool, async (c) => {
      await c.query('select pg_advisory_xact_lock(828002)');
      const { rows } = await c.query('select exists(select 1 from usuarios) as tem');
      if (rows[0].tem) throw new Erro(409, 'O app já foi configurado. Entre com seu usuário e senha.');
      const u = await c.query(
        `insert into usuarios (usuario, nome, senha_hash, perfil, email, whatsapp) values ($1,$2,$3,'admin',$4,$5) returning id`,
        [usuario, nome, hash, mail, zap],
      );
      const id = u.rows[0].id;
      const g = grupo ? await criarGrupo(c, lerDesafio({ nome: grupo }), id) : null;
      return { id, grupo: g };
    });
    await auth.criarSessao(pool, req, res, r.id);
    res.json({ ok: true, grupo: r.grupo });
  });

  // Convite: mostra o nome do grupo para quem abriu o link (antes de entrar ou criar a conta).
  const limiteConvite = auth.criarLimitador({ max: 60, janelaMs: 15 * 60000 });
  api.get('/convite/:codigo', async (req, res) => {
    if (!limiteConvite.permitido(req.ip)) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos.');
    const codigo = normalizarCodigo(req.params.codigo);
    const { rows } = codigo ? await pool.query(
      `select g.nome, g.inicio, g.fim, g.meta, g.icone_emoji, g.icone_cor, (select count(*) from membros m join usuarios u on u.id = m.usuario_id where m.grupo_id = g.id and u.ativo) as membros
         from grupos g where g.codigo = $1`, [codigo]) : { rows: [] };
    if (!rows[0]) throw new Erro(404, 'Código de convite não encontrado. Confira com quem te convidou.');
    res.json({ codigo, ...rows[0] });
  });

  // Cadastro aberto: qualquer pessoa cria a própria conta. Com um código de convite, já entra no grupo;
  // sem código, entra depois (criando um grupo ou com o código de alguém).
  api.post('/cadastro', async (req, res) => {
    if (!limiteLogin.permitido(req.ip)) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos.');
    const comCodigo = String(req.body.codigo || '').trim() !== '';
    const codigo = comCodigo ? normalizarCodigo(req.body.codigo) : null;
    if (comCodigo && !codigo) throw new Erro(400, 'Código de convite não encontrado. Confira com quem te convidou.');
    const usuario = auth.normalizarUsuario(req.body.usuario);
    const nome = texto(req.body.nome, { max: 80, obrigatorio: true, nome: 'o nome' });
    const mail = email(req.body.email);
    const zap = whatsapp(req.body.whatsapp);
    const e = auth.validarUsuario(usuario) || auth.validarSenha(req.body.senha, usuario);
    if (e) throw new Erro(400, e);
    const hash = await auth.gerarHash(req.body.senha);
    const r = await transacao(pool, async (c) => {
      // Enquanto não existe a administradora, a primeira conta é feita pelo primeiro acesso.
      await c.query('select pg_advisory_xact_lock(828002)');
      const { rows: tem } = await c.query('select exists(select 1 from usuarios) as tem');
      if (!tem[0].tem) throw new Erro(409, 'O app ainda não foi configurado.');
      const { rows: gs } = codigo ? await c.query('select id from grupos where codigo = $1', [codigo]) : { rows: [] };
      if (codigo && !gs[0]) throw new Erro(400, 'Código de convite não encontrado. Confira com quem te convidou.');
      const u = await c.query(
        `insert into usuarios (usuario, nome, senha_hash, perfil, email, whatsapp) values ($1,$2,$3,'participante',$4,$5)
         on conflict (usuario) do nothing returning id`,
        [usuario, nome, hash, mail, zap],
      ).catch(emailRepetido);
      if (!u.rows[0]) throw new Erro(409, 'Já existe alguém com esse nome de usuário. Escolha outro.');
      if (gs[0]) await c.query('insert into membros (grupo_id, usuario_id) values ($1,$2)', [gs[0].id, u.rows[0].id]);
      return { id: u.rows[0].id, grupo: gs[0] ? gs[0].id : null };
    });
    await auth.criarSessao(pool, req, res, r.id);
    res.json({ ok: true, grupo: r.grupo });
  });

  api.post('/entrar', async (req, res) => {
    if (!limiteLogin.permitido(req.ip)) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    const usuario = auth.normalizarUsuario(req.body.usuario);
    const senha = typeof req.body.senha === 'string' ? req.body.senha.slice(0, 300) : '';
    const invalido = new Erro(401, 'Usuário (ou e-mail) ou senha incorretos.');
    const { rows } = await pool.query(
      usuario.includes('@') ? 'select * from usuarios where lower(email) = $1' : 'select * from usuarios where usuario = $1', [usuario]);
    const u = rows[0];
    if (!u || !u.ativo) {
      await auth.gastarTempo(senha);
      throw invalido;
    }
    if (u.bloqueado_ate && new Date(u.bloqueado_ate) > new Date()) {
      const min = Math.ceil((new Date(u.bloqueado_ate) - Date.now()) / 60000);
      throw new Erro(429, `Muitas tentativas com senha errada. Tente de novo em ${min} min.`);
    }
    if (!(await auth.conferirSenha(senha, u.senha_hash))) {
      await pool.query(
        `update usuarios set
           bloqueado_ate = case when falhas + 1 >= $2 then now() + make_interval(mins => $3) else bloqueado_ate end,
           falhas = case when falhas + 1 >= $2 then 0 else falhas + 1 end
         where id = $1`,
        [u.id, auth.MAX_FALHAS, auth.BLOQUEIO_MIN],
      );
      throw invalido;
    }
    await pool.query('update usuarios set falhas = 0, bloqueado_ate = null where id = $1', [u.id]);
    await pool.query('delete from sessoes where expira_em < now()');
    await auth.criarSessao(pool, req, res, u.id);
    res.json({ ok: true });
  });

  // ---------- esqueci minha senha ----------
  // Endereço do app nos links dos e-mails. No Railway vem do domínio público do serviço.
  function enderecoDoApp(req) {
    if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '');
    if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
    return `${req.protocol}://${req.get('host')}`;
  }

  const limiteRecuperacao = auth.criarLimitador({ max: 10, janelaMs: 15 * 60000 });
  // Responde sempre igual, exista ou não a conta, para não revelar quem está cadastrado.
  api.post('/senha/esqueci', async (req, res) => {
    if (!limiteRecuperacao.permitido(req.ip)) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos.');
    const login = auth.normalizarUsuario(req.body.login).slice(0, 254);
    const resposta = { ok: true, recuperacao: correio.configurado };
    if (!login) throw new Erro(400, 'Informe seu e-mail ou nome de usuário.');
    const { rows } = await pool.query(
      `select id, nome, email from usuarios
        where ativo and email is not null and ${login.includes('@') ? 'lower(email) = $1' : 'usuario = $1'}`, [login]);
    const u = rows[0];
    if (!u) return res.json(resposta);
    const { rows: n } = await pool.query(
      `select count(*)::int as n from redefinicoes where usuario_id = $1 and criado_em > now() - interval '1 hour'`, [u.id]);
    if (n[0].n >= MAX_PEDIDOS_HORA) return res.json(resposta);
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query(
      `insert into redefinicoes (token_hash, usuario_id, expira_em) values ($1, $2, now() + make_interval(mins => $3))`,
      [auth.hashToken(token), u.id, REDEFINICAO_MIN]);
    const link = `${enderecoDoApp(req)}/#/nova-senha?t=${token}`;
    const primeiro = String(u.nome).split(/\s+/)[0];
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    correio.enviar({
      para: u.email,
      nome: u.nome,
      assunto: 'Crie uma senha nova no Study Rats',
      texto: `Oi, ${primeiro}!\n\nAlguém (provavelmente você) pediu para trocar a senha do Study Rats.\n`
        + `Para criar uma senha nova, abra este link (vale por ${REDEFINICAO_MIN} minutos):\n\n${link}\n\n`
        + 'Se não foi você, é só ignorar este e-mail: sua senha continua a mesma.',
      html: `<div style="font-family:Arial,sans-serif;font-size:16px;color:#222;max-width:480px">`
        + `<p>Oi, ${esc(primeiro)}!</p><p>Alguém (provavelmente você) pediu para trocar a senha do <b>Study Rats</b>.</p>`
        + `<p><a href="${esc(link)}" style="display:inline-block;background:#8538fd;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Criar senha nova</a></p>`
        + `<p style="color:#666;font-size:14px">O link vale por ${REDEFINICAO_MIN} minutos. Se não foi você, é só ignorar este e-mail: sua senha continua a mesma.</p></div>`,
    }).catch((e) => console.error('Erro ao enviar e-mail de redefinição:', e.message));
    res.json(resposta);
  });

  async function buscarRedefinicao(db, token) {
    const t = typeof token === 'string' && token.length <= 100 ? token : '';
    const { rows } = t ? await db.query(
      `select r.token_hash, u.id, u.usuario, u.nome from redefinicoes r join usuarios u on u.id = r.usuario_id
        where r.token_hash = $1 and r.usado_em is null and r.expira_em > now() and u.ativo`, [auth.hashToken(t)]) : { rows: [] };
    if (!rows[0]) throw new Erro(400, 'Esse link não vale mais. Ele expira em uma hora e só pode ser usado uma vez. Peça um novo.', 'link-invalido');
    return rows[0];
  }

  api.post('/senha/conferir', async (req, res) => {
    if (!limiteRecuperacao.permitido(req.ip)) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos.');
    const r = await buscarRedefinicao(pool, req.body.token);
    res.json({ nome: r.nome, usuario: r.usuario });
  });

  api.post('/senha/redefinir', async (req, res) => {
    if (!limiteRecuperacao.permitido(req.ip)) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos.');
    const id = await transacao(pool, async (c) => {
      const r = await buscarRedefinicao(c, req.body.token);
      const e = auth.validarSenha(req.body.senha, r.usuario);
      if (e) throw new Erro(400, e);
      const hash = await auth.gerarHash(req.body.senha);
      const marcado = await c.query('update redefinicoes set usado_em = now() where token_hash = $1 and usado_em is null', [r.token_hash]);
      if (!marcado.rowCount) throw new Erro(400, 'Esse link já foi usado. Peça um novo.', 'link-invalido');
      await c.query('update redefinicoes set usado_em = now() where usuario_id = $1 and usado_em is null', [r.id]);
      await c.query('update usuarios set senha_hash = $2, trocar_senha = false, falhas = 0, bloqueado_ate = null where id = $1', [r.id, hash]);
      // Sai de todos os aparelhos; entra só neste.
      await c.query('delete from sessoes where usuario_id = $1', [r.id]);
      return r.id;
    });
    await auth.criarSessao(pool, req, res, id);
    res.json({ ok: true });
  });

  api.post('/sair', async (req, res) => {
    await auth.encerrarSessao(pool, req, res);
    res.json({ ok: true });
  });

  // Daqui para baixo, tudo exige estar logado.
  api.use(async (req, res, next) => {
    const eu = await auth.usuarioDaSessao(pool, req, res);
    if (!eu) throw new Erro(401, 'Entre com seu usuário e senha.', 'login');
    req.eu = eu;
    if (eu.trocar_senha && req.path !== '/senha') throw new Erro(403, 'Crie uma senha nova para continuar.', 'trocar_senha');
    next();
  });

  const soAdmin = (req, res, next) => {
    if (req.eu.perfil !== 'admin') throw new Erro(403, 'Só o administrador pode fazer isso.');
    next();
  };

  api.post('/senha', async (req, res) => {
    const { rows } = await pool.query('select senha_hash from usuarios where id = $1', [req.eu.id]);
    if (!(await auth.conferirSenha(String(req.body.atual || ''), rows[0].senha_hash))) throw new Erro(400, 'A senha atual não confere.');
    const e = auth.validarSenha(req.body.nova, req.eu.usuario);
    if (e) throw new Erro(400, e);
    if (req.body.nova === req.body.atual) throw new Erro(400, 'A senha nova precisa ser diferente da atual.');
    const hash = await auth.gerarHash(req.body.nova);
    await pool.query('update usuarios set senha_hash = $2, trocar_senha = false where id = $1', [req.eu.id, hash]);
    // Sai de todos os outros aparelhos e mantém este.
    await pool.query('delete from sessoes where usuario_id = $1', [req.eu.id]);
    await auth.criarSessao(pool, req, res, req.eu.id);
    res.json({ ok: true });
  });

  // E-mail e WhatsApp da própria pessoa.
  api.put('/eu/contato', async (req, res) => {
    const mail = email(req.body.email);
    const zap = whatsapp(req.body.whatsapp);
    await pool.query('update usuarios set email = $2, whatsapp = $3 where id = $1', [req.eu.id, mail, zap]).catch(emailRepetido);
    res.json({ ok: true, email: mail, whatsapp: zap });
  });

  // ---------- grupos ----------
  // Devolve o meu papel no grupo ('dono' ou 'membro'). Quem não é do grupo nem fica sabendo que ele existe.
  async function exigirMembro(eu, grupoId, db = pool) {
    const { rows } = await db.query('select papel from membros where grupo_id = $1 and usuario_id = $2', [grupoId, eu.id]);
    if (!rows[0]) throw new Erro(404, 'Desafio não encontrado. Você pode ter saído dele.');
    return rows[0].papel;
  }
  async function exigirDono(eu, grupoId, db = pool) {
    if ((await exigirMembro(eu, grupoId, db)) !== 'dono') throw new Erro(403, 'Só quem é dono do desafio pode fazer isso.');
  }

  async function quantosGrupos(db, uid) {
    const { rows } = await db.query('select count(*) as n from membros where usuario_id = $1', [uid]);
    return rows[0].n;
  }

  api.get('/grupos', async (req, res) => {
    res.json((await pool.query(SELECT_GRUPOS, [req.eu.id, hoje()])).rows);
  });

  api.post('/grupos', async (req, res) => {
    const d = lerDesafio(req.body);
    const g = await transacao(pool, async (c) => {
      if ((await quantosGrupos(c, req.eu.id)) >= MAX_GRUPOS) throw new Erro(409, `Dá para participar de até ${MAX_GRUPOS} desafios.`);
      return criarGrupo(c, d, req.eu.id);
    });
    res.json(g);
  });

  api.post('/grupos/entrar', async (req, res) => {
    if (!limiteConvite.permitido(req.ip)) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos.');
    const codigo = normalizarCodigo(req.body.codigo);
    const r = await transacao(pool, async (c) => {
      const { rows } = codigo ? await c.query('select id, nome from grupos where codigo = $1', [codigo]) : { rows: [] };
      if (!rows[0]) throw new Erro(404, 'Código de convite não encontrado. Confira com quem te convidou.');
      const ja = await c.query('select 1 from membros where grupo_id = $1 and usuario_id = $2', [rows[0].id, req.eu.id]);
      if (ja.rows[0]) return { id: rows[0].id, nome: rows[0].nome, ja: true };
      if ((await quantosGrupos(c, req.eu.id)) >= MAX_GRUPOS) throw new Erro(409, `Dá para participar de até ${MAX_GRUPOS} desafios.`);
      await c.query('insert into membros (grupo_id, usuario_id) values ($1,$2)', [rows[0].id, req.eu.id]);
      return { id: rows[0].id, nome: rows[0].nome, ja: false };
    });
    res.json(r);
  });

  api.get('/grupos/:id', async (req, res) => {
    const id = inteiro(req.params.id);
    const papel = await exigirMembro(req.eu, id);
    const { rows: g } = await pool.query(`select g.id, g.nome, g.codigo, g.inicio, g.fim, g.meta, ${SITUACAO('g')}, ${ICONE('g')}, g.criado_em from grupos g where g.id = $1`, [id, hoje()]);
    const { rows: membros } = await pool.query(
      `select u.id, u.nome, ${FOTO_V('u')}, m.papel, m.entrou_em
         from membros m join usuarios u on u.id = m.usuario_id
        where m.grupo_id = $1 and u.ativo
        order by (m.papel = 'dono') desc, lower(u.nome)`,
      [id],
    );
    res.json({ ...g[0], papel, membros });
  });

  api.put('/grupos/:id', async (req, res) => {
    const id = inteiro(req.params.id);
    await exigirDono(req.eu, id);
    // Muda só o que veio no pedido (nome, início, fim, meta).
    const { rows } = await pool.query('select nome, inicio, fim, meta from grupos where id = $1', [id]);
    const d = lerDesafio(req.body || {}, rows[0]);
    await pool.query('update grupos set nome = $2, inicio = $3, fim = $4, meta = $5 where id = $1', [id, d.nome, d.inicio, d.fim, d.meta]);
    res.json({ ok: true });
  });

  // Código novo: o antigo para de funcionar (útil se o convite foi parar onde não devia).
  api.post('/grupos/:id/codigo', async (req, res) => {
    const id = inteiro(req.params.id);
    await exigirDono(req.eu, id);
    for (let tentativa = 0; tentativa < 10; tentativa++) {
      const codigo = gerarCodigo();
      const r = await pool.query(
        'update grupos set codigo = $2 where id = $1 and not exists(select 1 from grupos where codigo = $2) returning codigo',
        [id, codigo],
      );
      if (r.rows[0]) return res.json({ codigo: r.rows[0].codigo });
    }
    throw new Error('Não foi possível gerar um código de convite.');
  });

  api.delete('/grupos/:id', async (req, res) => {
    const id = inteiro(req.params.id);
    await exigirDono(req.eu, id);
    await pool.query('delete from grupos where id = $1', [id]);
    res.json({ ok: true });
  });

  // O grupo nunca fica sem dono: se o último dono sai, quem está há mais tempo vira dono.
  // Se não sobra ninguém, o grupo é apagado.
  async function arrumarDonos(c, grupoId) {
    const { rows } = await c.query(
      `select count(*) filter (where papel = 'dono') as donos, count(*) as todos from membros where grupo_id = $1`, [grupoId]);
    if (!rows[0].todos) { await c.query('delete from grupos where id = $1', [grupoId]); return; }
    if (!rows[0].donos) {
      await c.query(
        `update membros set papel = 'dono' where grupo_id = $1 and usuario_id = (
           select m.usuario_id from membros m join usuarios u on u.id = m.usuario_id
            where m.grupo_id = $1 order by u.ativo desc, m.entrou_em, m.usuario_id limit 1)`,
        [grupoId],
      );
    }
  }

  // Sair do grupo (o próprio id) ou tirar alguém (só o dono).
  api.delete('/grupos/:id/membros/:uid', async (req, res) => {
    const id = inteiro(req.params.id);
    const uid = inteiro(req.params.uid);
    await transacao(pool, async (c) => {
      await c.query('select id from grupos where id = $1 for update', [id]);
      if (uid === req.eu.id) {
        await exigirMembro(req.eu, id, c);
      } else {
        await exigirDono(req.eu, id, c);
        const { rows } = await c.query('select papel from membros where grupo_id = $1 and usuario_id = $2', [id, uid]);
        if (!rows[0]) throw new Erro(404, 'Essa pessoa não está no desafio.');
      }
      await c.query('delete from membros where grupo_id = $1 and usuario_id = $2', [id, uid]);
      await arrumarDonos(c, id);
    });
    res.json({ ok: true });
  });

  // Tornar alguém dono, ou deixar de ser dono (desde que fique outro dono).
  api.put('/grupos/:id/membros/:uid', async (req, res) => {
    const id = inteiro(req.params.id);
    const uid = inteiro(req.params.uid);
    const papel = req.body.papel;
    if (papel !== 'dono' && papel !== 'membro') throw new Erro(400, 'Papel inválido.');
    await transacao(pool, async (c) => {
      await c.query('select id from grupos where id = $1 for update', [id]);
      await exigirDono(req.eu, id, c);
      const r = await c.query('update membros set papel = $3 where grupo_id = $1 and usuario_id = $2', [id, uid, papel]);
      if (!r.rowCount) throw new Erro(404, 'Essa pessoa não está no desafio.');
      const { rows } = await c.query(
        `select count(*) as n from membros m join usuarios u on u.id = m.usuario_id
          where m.grupo_id = $1 and m.papel = 'dono' and u.ativo`, [id]);
      if (!rows[0].n) throw new Erro(409, 'O desafio precisa ter pelo menos um dono.');
    });
    res.json({ ok: true });
  });

  // ---------- ranking ----------
  // ?grupo=id (o desafio) e periodo: 7 (últimos 7 dias, contando hoje) ou desafio (do início ao fim, com a meta).
  // As questões de cada pessoa contam em todos os desafios de que ela participa.
  api.get('/ranking', async (req, res) => {
    const grupo = inteiro(req.query.grupo);
    await exigirMembro(req.eu, grupo);
    const h = hoje();
    const periodo = String(req.query.periodo || 'desafio');
    const { rows: gs } = await pool.query(`select g.id, g.nome, g.inicio, g.fim, g.meta, ${SITUACAO('g')}, ${ICONE('g')} from grupos g where g.id = $1`, [grupo, h]);
    const desafio = gs[0];
    let de, ate, meta = null;
    if (periodo === '7') {
      ate = h;
      de = somarDias(h, -6);
    } else if (periodo === 'desafio') {
      de = desafio.inicio;
      ate = desafio.fim;
      meta = desafio.meta;
    } else {
      throw new Erro(400, 'Período inválido.');
    }
    const { rows } = await pool.query(
      `select u.id as usuario_id, u.nome, ${FOTO_V('u')},
              coalesce(sum(r.quantidade), 0) as questoes,
              coalesce(sum(r.acertos), 0) as acertos,
              coalesce(sum(r.quantidade) filter (where r.acertos is not null), 0) as base_acertos,
              count(distinct r.dia) as dias,
              count(r.id) as registros,
              coalesce(sum(r.quantidade) filter (where r.dia = $3), 0) as hoje
         from membros m
         join usuarios u on u.id = m.usuario_id
         left join registros r on r.usuario_id = u.id and r.dia between $1 and $2
        where m.grupo_id = $4 and u.ativo
        group by u.id, u.nome, u.foto_em
        order by questoes desc,
                 (sum(r.acertos)::float / nullif(sum(r.quantidade) filter (where r.acertos is not null), 0)) desc nulls last,
                 dias desc, lower(u.nome)`,
      [de, ate, h, grupo],
    );
    // Desempate: com a mesma quantidade de questões, fica na frente quem tem a maior % de acertos
    // (quem não informou acertos fica atrás). Só divide a posição quem empata nas duas coisas.
    let pos = 0, anterior = null;
    rows.forEach((r, i) => {
      const chave = `${r.questoes}|${r.base_acertos ? r.acertos / r.base_acertos : ''}`;
      if (chave !== anterior) { pos = i + 1; anterior = chave; }
      r.posicao = pos;
    });
    const total = rows.reduce((s, r) => s + r.questoes, 0);
    res.json({ grupo, periodo, de, ate, hoje: h, desafio, meta, total, linhas: rows });
  });

  // ---------- pessoas ----------
  api.get('/pessoas/:id', async (req, res) => {
    const id = inteiro(req.params.id);
    const h = hoje();
    const { rows: us } = await pool.query(`select u.id, u.nome, u.ativo, ${FOTO_V('u')} from usuarios u where u.id = $2 and ${VISIVEL('u.id')}`, [req.eu.id, id]);
    if (!us[0]) throw new Erro(404, 'Pessoa não encontrada.');
    const { rows } = await pool.query(
      `select coalesce(sum(quantidade) filter (where dia = $2), 0) as hoje,
              coalesce(sum(quantidade) filter (where dia between $3 and $2), 0) as semana,
              coalesce(sum(quantidade) filter (where dia between $4 and $2), 0) as mes,
              coalesce(sum(quantidade), 0) as total,
              coalesce(sum(acertos), 0) as acertos,
              coalesce(sum(quantidade) filter (where acertos is not null), 0) as base_acertos,
              count(distinct dia) as dias
         from registros where usuario_id = $1`,
      [id, h, somarDias(h, -6), somarDias(h, -29)],
    );
    const { rows: dias } = await pool.query(
      'select distinct dia from registros where usuario_id = $1 and dia >= $2 order by dia desc',
      [id, somarDias(h, -400)],
    );
    const { rows: melhor } = await pool.query(
      'select dia, sum(quantidade) as questoes from registros where usuario_id = $1 group by dia order by 2 desc, dia desc limit 1',
      [id],
    );
    res.json({
      pessoa: us[0],
      ...rows[0],
      sequencia: sequencia(dias.map((d) => d.dia), h),
      melhor_dia: melhor[0] || null,
    });
  });

  // ---------- registros ----------
  // Lista do mural: mais recentes primeiro. ?grupo=id mostra os membros do grupo; ?usuario=id filtra uma pessoa;
  // ?antes=id pagina. Nunca aparece registro de quem não está em nenhum grupo comigo.
  api.get('/registros', async (req, res) => {
    const filtros = [VISIVEL('r.usuario_id')];
    const params = [req.eu.id];
    if (req.query.grupo) {
      const g = inteiro(req.query.grupo);
      await exigirMembro(req.eu, g);
      params.push(g);
      filtros.push(`r.usuario_id in (select usuario_id from membros where grupo_id = $${params.length})`);
    }
    if (req.query.usuario) { params.push(inteiro(req.query.usuario)); filtros.push(`r.usuario_id = $${params.length}`); }
    // ?de= e ?ate=: só os dias do período (o feed de um desafio).
    if (req.query.de) { params.push(data(req.query.de, 'o início')); filtros.push(`r.dia >= $${params.length}`); }
    if (req.query.ate) { params.push(data(req.query.ate, 'o fim')); filtros.push(`r.dia <= $${params.length}`); }
    // Ordem do feed: o dia estudado, do mais novo para o mais antigo. ?antes=AAAA-MM-DD_id continua de onde parou.
    if (req.query.antes) {
      const m = /^(\d{4}-\d{2}-\d{2})_(\d+)$/.exec(String(req.query.antes));
      if (!m || !dataValida(m[1])) throw new Erro(400, 'Pedido inválido.');
      params.push(m[1], Number(m[2]));
      filtros.push(`(r.dia, r.id) < ($${params.length - 1}::date, $${params.length})`);
    }
    params.push(POR_PAGINA + 1);
    const { rows } = await pool.query(
      `${SELECT_REGISTRO} where ${filtros.join(' and ')}
        order by r.dia desc, r.id desc limit $${params.length}`,
      params,
    );
    const mais = rows.length > POR_PAGINA;
    const pagina = rows.slice(0, POR_PAGINA);
    const ultimo = pagina[pagina.length - 1];
    res.json({ registros: pagina, mais, proximo: mais ? `${ultimo.dia}_${ultimo.id}` : null });
  });

  async function buscarRegistro(db, eu, id) {
    const { rows } = await db.query(`${SELECT_REGISTRO} where r.id = $2 and ${VISIVEL('r.usuario_id')}`, [eu.id, id]);
    if (!rows[0]) throw new Erro(404, 'Registro não encontrado. Ele pode ter sido excluído.');
    return rows[0];
  }

  api.get('/registros/:id', async (req, res) => {
    const r = await buscarRegistro(pool, req.eu, inteiro(req.params.id));
    const { rows } = await pool.query(
      `select u.nome from curtidas c join usuarios u on u.id = c.usuario_id
        where c.registro_id = $2 and ${VISIVEL('c.usuario_id')} order by c.em`,
      [req.eu.id, r.id],
    );
    res.json({ ...r, quem_curtiu: rows.map((x) => x.nome) });
  });

  async function enviarImagem(req, res, coluna, mime, id) {
    const { rows } = await pool.query(
      `select r.${coluna} as dados, r.${mime} as mime from registros r where r.id = $2 and ${VISIVEL('r.usuario_id')}`,
      [req.eu.id, id],
    );
    if (!rows[0] || !rows[0].dados) throw new Erro(404, 'Foto não encontrada.');
    res.setHeader('Content-Type', rows[0].mime);
    res.setHeader('Cache-Control', 'private, max-age=604800');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(rows[0].dados);
  }
  api.get('/registros/:id/foto', (req, res) => enviarImagem(req, res, 'foto', 'foto_mime', inteiro(req.params.id)));
  api.get('/registros/:id/foto2', (req, res) => enviarImagem(req, res, 'foto2', 'foto2_mime', inteiro(req.params.id)));
  api.get('/registros/:id/miniatura', (req, res) => enviarImagem(req, res, 'miniatura', 'miniatura_mime', inteiro(req.params.id)));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FOTO, files: 3, fields: 10 },
  });
  const receberFotos = (req, res, next) => upload.fields([{ name: 'foto', maxCount: 1 }, { name: 'miniatura', maxCount: 1 }, { name: 'foto2', maxCount: 1 }])(req, res, (e) => {
    if (e && e.code === 'LIMIT_FILE_SIZE') return next(new Erro(413, 'A foto passa de 8 MB. Envie uma foto menor.'));
    if (e) return next(new Erro(400, 'Não foi possível receber a foto.'));
    next();
  });

  function lerFotos(req, obrigatoria) {
    const foto = req.files && req.files.foto && req.files.foto[0];
    const mini = req.files && req.files.miniatura && req.files.miniatura[0];
    if (!foto || !foto.size) {
      if (obrigatoria) throw new Erro(400, 'Anexe uma foto para comprovar as questões.');
      return null;
    }
    const fotoMime = tipoDaImagem(foto.buffer);
    if (!fotoMime) throw new Erro(400, 'A foto precisa ser uma imagem JPG, PNG ou WEBP.');
    // Sem miniatura, a própria foto serve de miniatura.
    let miniDados = foto.buffer, miniMime = fotoMime;
    if (mini && mini.size) {
      if (mini.size > MAX_MINIATURA) throw new Erro(413, 'A miniatura da foto está grande demais.');
      miniMime = tipoDaImagem(mini.buffer);
      if (!miniMime) throw new Erro(400, 'A miniatura precisa ser uma imagem JPG, PNG ou WEBP.');
      miniDados = mini.buffer;
    }
    return { foto: foto.buffer, fotoMime, miniatura: miniDados, miniaturaMime: miniMime };
  }

  // Segunda foto (opcional): o print das métricas, por exemplo.
  function lerFoto2(req) {
    const f = req.files && req.files.foto2 && req.files.foto2[0];
    if (!f || !f.size) return null;
    const mime = tipoDaImagem(f.buffer);
    if (!mime) throw new Erro(400, 'A segunda foto precisa ser uma imagem JPG, PNG ou WEBP.');
    return { dados: f.buffer, mime };
  }

  function lerCampos(b) {
    const dia = diaDoRegistro(b.dia);
    const qtd = quantidade(b.quantidade);
    return {
      dia,
      quantidade: qtd,
      acertos: acertos(b.acertos, qtd),
      observacao: texto(b.observacao, { max: 500, nome: 'a observação' }),
    };
  }

  api.post('/registros', receberFotos, async (req, res) => {
    const c = lerCampos(req.body || {});
    const f = lerFotos(req, true);
    const f2 = lerFoto2(req);
    // Um check-in por dia. A trava por pessoa evita dois envios ao mesmo tempo (toque duplo).
    const c2 = await pool.connect();
    try {
      await c2.query('begin');
      await c2.query('select pg_advisory_xact_lock(828002, $1)', [req.eu.id]);
      await exigirDiaLivre(c2, req.eu.id, c.dia);
      const { rows } = await c2.query(
      `insert into registros (usuario_id, dia, quantidade, acertos, observacao, foto, foto_mime, miniatura, miniatura_mime, foto2, foto2_mime)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [req.eu.id, c.dia, c.quantidade, c.acertos, c.observacao, f.foto, f.fotoMime, f.miniatura, f.miniaturaMime,
        f2 && f2.dados, f2 && f2.mime],
      );
      await c2.query('commit');
      res.json({ id: rows[0].id });
    } catch (e) {
      await c2.query('rollback');
      throw e;
    } finally {
      c2.release();
    }
  });

  async function exigirDiaLivre(db, usuarioId, dia, menosId = 0) {
    const { rows } = await db.query('select id from registros where usuario_id = $1 and dia = $2 and id <> $3 limit 1', [usuarioId, dia, menosId]);
    if (rows[0]) {
      throw new Erro(409, `Você já fez o check-in ${dia === hoje() ? 'de hoje' : 'de ontem'}. Para mudar, altere o registro desse dia.`, `dia-ocupado:${rows[0].id}`);
    }
  }

  // Só quem registrou altera. A foto é opcional na alteração (sem foto, mantém a anterior).
  api.put('/registros/:id', receberFotos, async (req, res) => {
    const id = inteiro(req.params.id);
    const r = await buscarRegistro(pool, req.eu, id);
    if (r.usuario_id !== req.eu.id) throw new Erro(403, 'Só quem registrou pode alterar.');
    if (r.dia < somarDias(hoje(), -DIAS_PARA_TRAS)) throw new Erro(403, 'Esse dia já fechou: só dá para alterar os registros de hoje e de ontem.');
    const c = lerCampos(req.body || {});
    if (c.dia !== r.dia) await exigirDiaLivre(pool, req.eu.id, c.dia, id);
    const f = lerFotos(req, false);
    const f2 = lerFoto2(req);
    if (f2) await pool.query('update registros set foto2=$2, foto2_mime=$3 where id=$1', [id, f2.dados, f2.mime]);
    else if (String((req.body || {}).remover_foto2) === '1') await pool.query('update registros set foto2=null, foto2_mime=null where id=$1', [id]);
    await pool.query(
      `update registros set dia=$2, quantidade=$3, acertos=$4, observacao=$5, atualizado_em=now()
         ${f ? ', foto=$6, foto_mime=$7, miniatura=$8, miniatura_mime=$9' : ''}
       where id=$1`,
      f ? [id, c.dia, c.quantidade, c.acertos, c.observacao, f.foto, f.fotoMime, f.miniatura, f.miniaturaMime]
        : [id, c.dia, c.quantidade, c.acertos, c.observacao],
    );
    res.json({ ok: true });
  });

  // Quem registrou exclui; o administrador também (para tirar registro indevido).
  api.delete('/registros/:id', async (req, res) => {
    const id = inteiro(req.params.id);
    const r = await buscarRegistro(pool, req.eu, id);
    if (r.usuario_id !== req.eu.id && req.eu.perfil !== 'admin') throw new Erro(403, 'Só quem registrou pode excluir.');
    await pool.query('delete from registros where id = $1', [id]);
    res.json({ ok: true });
  });

  api.post('/registros/:id/curtir', async (req, res) => {
    const id = inteiro(req.params.id);
    await buscarRegistro(pool, req.eu, id);
    await pool.query('insert into curtidas (registro_id, usuario_id) values ($1,$2) on conflict do nothing', [id, req.eu.id]);
    const { rows } = await pool.query('select count(*) as n from curtidas where registro_id = $1', [id]);
    res.json({ curtidas: rows[0].n, eu_curti: true });
  });

  api.delete('/registros/:id/curtir', async (req, res) => {
    const id = inteiro(req.params.id);
    await pool.query('delete from curtidas where registro_id = $1 and usuario_id = $2', [id, req.eu.id]);
    const { rows } = await pool.query('select count(*) as n from curtidas where registro_id = $1', [id]);
    res.json({ curtidas: rows[0].n, eu_curti: false });
  });

  // ---------- foto de perfil ----------
  // O aparelho já manda a foto recortada em quadrado e reduzida; aqui só confere o tipo e o tamanho.
  const uploadPerfil = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FOTO_PERFIL, files: 1, fields: 2 } });
  api.put('/eu/foto', (req, res, next) => uploadPerfil.single('foto')(req, res, (e) => {
    if (e && e.code === 'LIMIT_FILE_SIZE') return next(new Erro(413, 'A foto está grande demais.'));
    if (e) return next(new Erro(400, 'Não foi possível receber a foto.'));
    next();
  }), async (req, res) => {
    if (!req.file || !req.file.size) throw new Erro(400, 'Escolha uma foto.');
    const mime = tipoDaImagem(req.file.buffer);
    if (!mime) throw new Erro(400, 'A foto precisa ser uma imagem JPG, PNG ou WEBP.');
    await transacao(pool, async (c) => {
      await c.query(
        `insert into fotos_perfil (usuario_id, foto, mime) values ($1,$2,$3)
         on conflict (usuario_id) do update set foto = excluded.foto, mime = excluded.mime`,
        [req.eu.id, req.file.buffer, mime],
      );
      await c.query('update usuarios set foto_em = clock_timestamp(), avatar_rato = null, avatar_cor = null where id = $1', [req.eu.id]);
    });
    const { rows } = await pool.query(`select ${FOTO_V('u')} from usuarios u where id = $1`, [req.eu.id]);
    res.json(rows[0]);
  });

  api.delete('/eu/foto', async (req, res) => {
    await transacao(pool, async (c) => {
      await c.query('delete from fotos_perfil where usuario_id = $1', [req.eu.id]);
      await c.query('update usuarios set foto_em = null, avatar_rato = null, avatar_cor = null where id = $1', [req.eu.id]);
    });
    res.json({ ok: true });
  });

  // A foto de alguém: só de quem está em algum grupo comigo (ou a minha).
  // ---------- ícone do desafio (só o dono troca; os membros veem) ----------
  api.put('/grupos/:id/icone', async (req, res) => {
    const id = inteiro(req.params.id);
    await exigirDono(req.eu, id);
    const cor = CORES_ICONE.includes(req.body.cor) ? req.body.cor : 'roxo';
    let emoji = null, rato = null;
    if (req.body.rato) {
      if (!RATOS.includes(req.body.rato)) throw new Erro(400, 'Escolha um dos ratinhos.');
      rato = req.body.rato;
    } else {
      emoji = String(req.body.emoji || '').trim();
      const segs = [...new Intl.Segmenter('pt', { granularity: 'grapheme' }).segment(emoji)];
      if (segs.length !== 1 || emoji.length > 16 || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(emoji)) {
        throw new Erro(400, 'Escolha um emoji (só um).');
      }
    }
    await pool.query(
      `update grupos set icone_emoji = $2, icone_rato = $3, icone_cor = $4, icone = null, icone_mime = null, icone_em = clock_timestamp() where id = $1`,
      [id, emoji, rato, cor]);
    res.json({ ok: true });
  });

  const uploadIcone = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_ICONE, files: 1, fields: 2 } });
  api.put('/grupos/:id/icone/foto', (req, res, next) => uploadIcone.single('foto')(req, res, (e) => {
    if (e && e.code === 'LIMIT_FILE_SIZE') return next(new Erro(413, 'A foto está grande demais.'));
    if (e) return next(new Erro(400, 'Não foi possível receber a foto.'));
    next();
  }), async (req, res) => {
    const id = inteiro(req.params.id);
    await exigirDono(req.eu, id);
    if (!req.file || !req.file.size) throw new Erro(400, 'Escolha uma foto.');
    const mime = tipoDaImagem(req.file.buffer);
    if (!mime) throw new Erro(400, 'A foto precisa ser uma imagem JPG, PNG ou WEBP.');
    await pool.query(
      `update grupos set icone = $2, icone_mime = $3, icone_emoji = null, icone_rato = null, icone_cor = null, icone_em = clock_timestamp() where id = $1`,
      [id, req.file.buffer, mime]);
    res.json({ ok: true });
  });

  api.delete('/grupos/:id/icone', async (req, res) => {
    const id = inteiro(req.params.id);
    await exigirDono(req.eu, id);
    await pool.query(`update grupos set icone = null, icone_mime = null, icone_emoji = null, icone_rato = null, icone_cor = null, icone_em = null where id = $1`, [id]);
    res.json({ ok: true });
  });

  api.get('/grupos/:id/icone', async (req, res) => {
    const id = inteiro(req.params.id);
    await exigirMembro(req.eu, id);
    const { rows } = await pool.query('select icone, icone_mime from grupos where id = $1', [id]);
    if (!rows[0] || !rows[0].icone) throw new Erro(404, 'Ícone não encontrado.');
    res.setHeader('Content-Type', rows[0].icone_mime);
    res.setHeader('Cache-Control', 'private, max-age=31536000');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(rows[0].icone);
  });

  api.put('/eu/avatar', async (req, res) => {
    if (!RATOS.includes(req.body.rato)) throw new Erro(400, 'Escolha um dos ratinhos.');
    const cor = CORES_ICONE.includes(req.body.cor) ? req.body.cor : 'roxo';
    await transacao(pool, async (c) => {
      await c.query('delete from fotos_perfil where usuario_id = $1', [req.eu.id]);
      await c.query('update usuarios set foto_em = null, avatar_rato = $2, avatar_cor = $3 where id = $1', [req.eu.id, req.body.rato, cor]);
    });
    res.json({ foto_v: null, avatar_rato: req.body.rato, avatar_cor: cor });
  });

  api.get('/usuarios/:id/foto', async (req, res) => {
    const id = inteiro(req.params.id);
    const { rows } = await pool.query(
      `select f.foto, f.mime from fotos_perfil f where f.usuario_id = $2 and ${VISIVEL('f.usuario_id')}`,
      [req.eu.id, id],
    );
    if (!rows[0]) throw new Erro(404, 'Foto não encontrada.');
    res.setHeader('Content-Type', rows[0].mime);
    res.setHeader('Cache-Control', 'private, max-age=31536000');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(rows[0].foto);
  });

  // ---------- usuários (administrador) ----------
  api.get('/usuarios', soAdmin, async (req, res) => {
    const { rows } = await pool.query('select id, usuario, nome, perfil, ativo, trocar_senha, email is not null as tem_email, criado_em from usuarios order by ativo desc, lower(nome)');
    res.json(rows);
  });

  api.post('/usuarios', soAdmin, async (req, res) => {
    const usuario = auth.normalizarUsuario(req.body.usuario);
    const nome = texto(req.body.nome, { max: 80, obrigatorio: true, nome: 'o nome' });
    const perfil = req.body.perfil || 'participante';
    if (!PERFIS[perfil]) throw new Erro(400, 'Escolha o perfil.');
    const e = auth.validarUsuario(usuario) || auth.validarSenha(req.body.senha, usuario);
    if (e) throw new Erro(400, e);
    const existe = await pool.query('select 1 from usuarios where usuario = $1', [usuario]);
    if (existe.rows[0]) throw new Erro(409, 'Já existe alguém com esse nome de usuário.');
    const grupo = req.body.grupo_id ? inteiro(req.body.grupo_id) : null;
    if (grupo) await exigirMembro(req.eu, grupo);
    const hash = await auth.gerarHash(req.body.senha);
    const id = await transacao(pool, async (c) => {
      const { rows } = await c.query(
        `insert into usuarios (usuario, nome, senha_hash, perfil, trocar_senha) values ($1,$2,$3,$4,true) returning id`,
        [usuario, nome, hash, perfil],
      );
      if (grupo) await c.query('insert into membros (grupo_id, usuario_id) values ($1,$2)', [grupo, rows[0].id]);
      return rows[0].id;
    });
    res.json({ id });
  });

  async function garantirOutroAdmin(c, id) {
    const { rows } = await c.query(`select count(*) as n from usuarios where perfil = 'admin' and ativo and id <> $1`, [id]);
    if (!rows[0].n) throw new Erro(409, 'Precisa existir pelo menos um administrador ativo.');
  }

  api.put('/usuarios/:id', soAdmin, async (req, res) => {
    const id = inteiro(req.params.id);
    const nome = texto(req.body.nome, { max: 80, obrigatorio: true, nome: 'o nome' });
    const perfil = req.body.perfil;
    const ativo = req.body.ativo !== false;
    if (!PERFIS[perfil]) throw new Erro(400, 'Escolha o perfil.');
    await transacao(pool, async (c) => {
      await c.query('select pg_advisory_xact_lock(828003)');
      const { rows } = await c.query('select * from usuarios where id = $1 for update', [id]);
      if (!rows[0]) throw new Erro(404, 'Usuário não encontrado.');
      if (id === req.eu.id && (!ativo || perfil !== 'admin')) throw new Erro(409, 'Você não pode desativar nem mudar o perfil do seu próprio usuário.');
      if (rows[0].perfil === 'admin' && rows[0].ativo && (!ativo || perfil !== 'admin')) await garantirOutroAdmin(c, id);
      await c.query('update usuarios set nome=$2, perfil=$3, ativo=$4 where id=$1', [id, nome, perfil, ativo]);
      if (!ativo) await c.query('delete from sessoes where usuario_id = $1', [id]);
    });
    res.json({ ok: true });
  });

  // O administrador define uma senha provisória; a pessoa é obrigada a trocar ao entrar.
  api.post('/usuarios/:id/senha', soAdmin, async (req, res) => {
    const id = inteiro(req.params.id);
    const { rows } = await pool.query('select usuario from usuarios where id = $1', [id]);
    if (!rows[0]) throw new Erro(404, 'Usuário não encontrado.');
    if (id === req.eu.id) throw new Erro(409, 'Para mudar a sua própria senha, use "Trocar minha senha".');
    const e = auth.validarSenha(req.body.senha, rows[0].usuario);
    if (e) throw new Erro(400, e);
    const hash = await auth.gerarHash(req.body.senha);
    await pool.query('update usuarios set senha_hash=$2, trocar_senha=true, falhas=0, bloqueado_ate=null where id=$1', [id, hash]);
    await pool.query('delete from sessoes where usuario_id = $1', [id]);
    res.json({ ok: true });
  });

  api.use((req, res) => {
    res.status(404).json({ erro: 'Não encontrado.' });
  });

  // Erros da API sempre em JSON.
  api.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err instanceof Erro) return res.status(err.status).json({ erro: err.message, codigo: err.codigo });
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Pedido inválido.' });
    if (err && err.type === 'entity.too.large') return res.status(413).json({ erro: 'Pedido grande demais.' });
    console.error(err);
    res.status(500).json({ erro: 'Ocorreu um erro inesperado. Tente de novo.' });
  });

  app.use('/api', api);

  const publico = path.join(__dirname, '..', 'public');
  app.use(express.static(publico, {
    index: false,
    setHeaders(res, arquivo) {
      if (/\.woff2$/.test(arquivo)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      else res.setHeader('Cache-Control', 'no-cache');
    },
  }));
  app.get(/^\/(?!api\/).*/, (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(publico, 'index.html'));
  });

  return app;
}

module.exports = { criarApp, Erro, sequencia, normalizarCodigo };
