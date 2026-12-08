const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const multer = require('multer');

const auth = require('./auth');
const { transacao } = require('./db');
const { dataValida, somarDias, hoje } = require('./datas');

const PERFIS = { admin: 'Administrador', participante: 'Participante' };
const MAX_QUESTOES = 2000; // por registro
const DIAS_PARA_TRAS = 60; // até quantos dias atrás dá para registrar
const MAX_FOTO = 8 * 1024 * 1024;
const MAX_MINIATURA = 1024 * 1024;
const POR_PAGINA = 20;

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
  if (d < somarDias(h, -DIAS_PARA_TRAS)) throw new Erro(400, `Só dá para registrar questões dos últimos ${DIAS_PARA_TRAS} dias.`);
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

const SELECT_REGISTRO = `
  select r.id, r.usuario_id, u.nome, r.dia, r.quantidade, r.acertos, r.materia, r.observacao,
         r.criado_em, r.atualizado_em,
         (select count(*) from curtidas c where c.registro_id = r.id) as curtidas,
         exists(select 1 from curtidas c where c.registro_id = r.id and c.usuario_id = $1) as eu_curti
    from registros r join usuarios u on u.id = r.usuario_id`;

function criarApp(pool) {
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
    if (!eu) {
      const { rows } = await pool.query('select exists(select 1 from usuarios) as tem');
      configurado = rows[0].tem;
    }
    res.json({ configurado, eu, hoje: hoje(), senhaMin: auth.SENHA_MIN, perfis: PERFIS, diasParaTras: DIAS_PARA_TRAS, maxQuestoes: MAX_QUESTOES });
  });

  // Primeiro acesso: cria o administrador. Só funciona enquanto não existir nenhum usuário.
  api.post('/primeiro-acesso', async (req, res) => {
    if (!limiteLogin.permitido(req.ip)) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos.');
    const usuario = auth.normalizarUsuario(req.body.usuario);
    const nome = texto(req.body.nome, { max: 80, obrigatorio: true, nome: 'o nome' });
    const e = auth.validarUsuario(usuario) || auth.validarSenha(req.body.senha, usuario);
    if (e) throw new Erro(400, e);
    const hash = await auth.gerarHash(req.body.senha);
    const id = await transacao(pool, async (c) => {
      await c.query('select pg_advisory_xact_lock(828002)');
      const { rows } = await c.query('select exists(select 1 from usuarios) as tem');
      if (rows[0].tem) throw new Erro(409, 'O app já foi configurado. Entre com seu usuário e senha.');
      const r = await c.query(
        `insert into usuarios (usuario, nome, senha_hash, perfil) values ($1,$2,$3,'admin') returning id`,
        [usuario, nome, hash],
      );
      return r.rows[0].id;
    });
    await auth.criarSessao(pool, req, res, id);
    res.json({ ok: true });
  });

  api.post('/entrar', async (req, res) => {
    if (!limiteLogin.permitido(req.ip)) throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    const usuario = auth.normalizarUsuario(req.body.usuario);
    const senha = typeof req.body.senha === 'string' ? req.body.senha.slice(0, 300) : '';
    const invalido = new Erro(401, 'Usuário ou senha incorretos.');
    const { rows } = await pool.query('select * from usuarios where usuario = $1', [usuario]);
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

  // ---------- desafios ----------
  async function buscarDesafio(id) {
    const { rows } = await pool.query('select id, nome, inicio, fim, meta from desafios where id = $1', [id]);
    if (!rows[0]) throw new Erro(404, 'Desafio não encontrado.');
    return rows[0];
  }

  api.get('/desafios', async (req, res) => {
    const h = hoje();
    const { rows } = await pool.query(
      `select id, nome, inicio, fim, meta,
              case when $1 < inicio then 'futuro' when $1 > fim then 'encerrado' else 'andamento' end as situacao
         from desafios
        order by (case when $1 between inicio and fim then 0 when $1 < inicio then 1 else 2 end), fim desc, id desc`,
      [h],
    );
    res.json(rows);
  });

  function lerDesafio(b) {
    const nome = texto(b.nome, { max: 80, obrigatorio: true, nome: 'o nome do desafio' });
    const inicio = data(b.inicio, 'o início');
    const fim = data(b.fim, 'o fim');
    if (fim < inicio) throw new Erro(400, 'O fim do desafio precisa ser depois do início.');
    let meta = null;
    if (b.meta != null && b.meta !== '') {
      meta = Number(b.meta);
      if (!Number.isInteger(meta) || meta <= 0 || meta > 10_000_000) throw new Erro(400, 'A meta precisa ser um número inteiro maior que zero.');
    }
    return { nome, inicio, fim, meta };
  }

  api.post('/desafios', soAdmin, async (req, res) => {
    const d = lerDesafio(req.body);
    const { rows } = await pool.query(
      'insert into desafios (nome, inicio, fim, meta, criado_por) values ($1,$2,$3,$4,$5) returning id',
      [d.nome, d.inicio, d.fim, d.meta, req.eu.id],
    );
    res.json({ id: rows[0].id });
  });

  api.put('/desafios/:id', soAdmin, async (req, res) => {
    const id = inteiro(req.params.id);
    const d = lerDesafio(req.body);
    const r = await pool.query('update desafios set nome=$2, inicio=$3, fim=$4, meta=$5 where id=$1', [id, d.nome, d.inicio, d.fim, d.meta]);
    if (!r.rowCount) throw new Erro(404, 'Desafio não encontrado.');
    res.json({ ok: true });
  });

  api.delete('/desafios/:id', soAdmin, async (req, res) => {
    const id = inteiro(req.params.id);
    const r = await pool.query('delete from desafios where id = $1', [id]);
    if (!r.rowCount) throw new Erro(404, 'Desafio não encontrado.');
    res.json({ ok: true });
  });

  // ---------- ranking ----------
  // periodo: 7 (últimos 7 dias, contando hoje), 30 (últimos 30 dias) ou desafio (com ?desafio=id).
  api.get('/ranking', async (req, res) => {
    const h = hoje();
    const periodo = String(req.query.periodo || '7');
    let de, ate, desafio = null;
    if (periodo === '7' || periodo === '30') {
      ate = h;
      de = somarDias(h, -(Number(periodo) - 1));
    } else if (periodo === 'desafio') {
      desafio = await buscarDesafio(inteiro(req.query.desafio));
      de = desafio.inicio;
      ate = desafio.fim;
    } else {
      throw new Erro(400, 'Período inválido.');
    }
    const { rows } = await pool.query(
      `select u.id as usuario_id, u.nome,
              coalesce(sum(r.quantidade), 0) as questoes,
              coalesce(sum(r.acertos), 0) as acertos,
              coalesce(sum(r.quantidade) filter (where r.acertos is not null), 0) as base_acertos,
              count(distinct r.dia) as dias,
              count(r.id) as registros,
              coalesce(sum(r.quantidade) filter (where r.dia = $3), 0) as hoje
         from usuarios u
         left join registros r on r.usuario_id = u.id and r.dia between $1 and $2
        where u.ativo
        group by u.id, u.nome
        order by questoes desc, dias desc, lower(u.nome)`,
      [de, ate, h],
    );
    // Posição com empate: quem tem a mesma quantidade fica na mesma posição.
    let pos = 0, anterior = null;
    rows.forEach((r, i) => {
      if (r.questoes !== anterior) { pos = i + 1; anterior = r.questoes; }
      r.posicao = pos;
    });
    const total = rows.reduce((s, r) => s + r.questoes, 0);
    res.json({ periodo, de, ate, hoje: h, desafio, total, linhas: rows });
  });

  // ---------- pessoas ----------
  api.get('/pessoas/:id', async (req, res) => {
    const id = inteiro(req.params.id);
    const h = hoje();
    const { rows: us } = await pool.query('select id, nome, ativo from usuarios where id = $1', [id]);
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
    const { rows: materias } = await pool.query(
      `select coalesce(materia, 'Sem matéria') as materia, sum(quantidade) as questoes,
              coalesce(sum(acertos), 0) as acertos,
              coalesce(sum(quantidade) filter (where acertos is not null), 0) as base_acertos
         from registros where usuario_id = $1 group by 1 order by 2 desc limit 12`,
      [id],
    );
    res.json({
      pessoa: us[0],
      ...rows[0],
      sequencia: sequencia(dias.map((d) => d.dia), h),
      melhor_dia: melhor[0] || null,
      materias,
    });
  });

  // ---------- registros ----------
  // Lista do mural: mais recentes primeiro. ?usuario=id filtra uma pessoa; ?antes=id pagina.
  api.get('/registros', async (req, res) => {
    const filtros = [];
    const params = [req.eu.id];
    if (req.query.usuario) { params.push(inteiro(req.query.usuario)); filtros.push(`r.usuario_id = $${params.length}`); }
    if (req.query.antes) { params.push(inteiro(req.query.antes)); filtros.push(`r.id < $${params.length}`); }
    params.push(POR_PAGINA + 1);
    const { rows } = await pool.query(
      `${SELECT_REGISTRO} ${filtros.length ? `where ${filtros.join(' and ')}` : ''}
        order by r.id desc limit $${params.length}`,
      params,
    );
    const mais = rows.length > POR_PAGINA;
    res.json({ registros: rows.slice(0, POR_PAGINA), mais });
  });

  async function buscarRegistro(db, eu, id) {
    const { rows } = await db.query(`${SELECT_REGISTRO} where r.id = $2`, [eu.id, id]);
    if (!rows[0]) throw new Erro(404, 'Registro não encontrado. Ele pode ter sido excluído.');
    return rows[0];
  }

  api.get('/registros/:id', async (req, res) => {
    const r = await buscarRegistro(pool, req.eu, inteiro(req.params.id));
    const { rows } = await pool.query(
      `select u.nome from curtidas c join usuarios u on u.id = c.usuario_id where c.registro_id = $1 order by c.em`,
      [r.id],
    );
    res.json({ ...r, quem_curtiu: rows.map((x) => x.nome) });
  });

  async function enviarImagem(res, coluna, mime, id) {
    const { rows } = await pool.query(`select ${coluna} as dados, ${mime} as mime from registros where id = $1`, [id]);
    if (!rows[0]) throw new Erro(404, 'Foto não encontrada.');
    res.setHeader('Content-Type', rows[0].mime);
    res.setHeader('Cache-Control', 'private, max-age=604800');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(rows[0].dados);
  }
  api.get('/registros/:id/foto', (req, res) => enviarImagem(res, 'foto', 'foto_mime', inteiro(req.params.id)));
  api.get('/registros/:id/miniatura', (req, res) => enviarImagem(res, 'miniatura', 'miniatura_mime', inteiro(req.params.id)));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FOTO, files: 2, fields: 10 },
  });
  const receberFotos = (req, res, next) => upload.fields([{ name: 'foto', maxCount: 1 }, { name: 'miniatura', maxCount: 1 }])(req, res, (e) => {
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

  function lerCampos(b) {
    const dia = diaDoRegistro(b.dia);
    const qtd = quantidade(b.quantidade);
    return {
      dia,
      quantidade: qtd,
      acertos: acertos(b.acertos, qtd),
      materia: texto(b.materia, { max: 60, nome: 'a matéria' }),
      observacao: texto(b.observacao, { max: 500, nome: 'a observação' }),
    };
  }

  api.post('/registros', receberFotos, async (req, res) => {
    const c = lerCampos(req.body || {});
    const f = lerFotos(req, true);
    const { rows } = await pool.query(
      `insert into registros (usuario_id, dia, quantidade, acertos, materia, observacao, foto, foto_mime, miniatura, miniatura_mime)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [req.eu.id, c.dia, c.quantidade, c.acertos, c.materia, c.observacao, f.foto, f.fotoMime, f.miniatura, f.miniaturaMime],
    );
    res.json({ id: rows[0].id });
  });

  // Só quem registrou altera. A foto é opcional na alteração (sem foto, mantém a anterior).
  api.put('/registros/:id', receberFotos, async (req, res) => {
    const id = inteiro(req.params.id);
    const r = await buscarRegistro(pool, req.eu, id);
    if (r.usuario_id !== req.eu.id) throw new Erro(403, 'Só quem registrou pode alterar.');
    const c = lerCampos(req.body || {});
    const f = lerFotos(req, false);
    await pool.query(
      `update registros set dia=$2, quantidade=$3, acertos=$4, materia=$5, observacao=$6, atualizado_em=now()
         ${f ? ', foto=$7, foto_mime=$8, miniatura=$9, miniatura_mime=$10' : ''}
       where id=$1`,
      f ? [id, c.dia, c.quantidade, c.acertos, c.materia, c.observacao, f.foto, f.fotoMime, f.miniatura, f.miniaturaMime]
        : [id, c.dia, c.quantidade, c.acertos, c.materia, c.observacao],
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

  // ---------- usuários (administrador) ----------
  api.get('/usuarios', soAdmin, async (req, res) => {
    const { rows } = await pool.query('select id, usuario, nome, perfil, ativo, trocar_senha, criado_em from usuarios order by ativo desc, lower(nome)');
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
    const hash = await auth.gerarHash(req.body.senha);
    const { rows } = await pool.query(
      `insert into usuarios (usuario, nome, senha_hash, perfil, trocar_senha) values ($1,$2,$3,$4,true) returning id`,
      [usuario, nome, hash, perfil],
    );
    res.json({ id: rows[0].id });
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

module.exports = { criarApp, Erro, sequencia };
