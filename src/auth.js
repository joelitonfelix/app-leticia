const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);

const SENHA_MIN = 8;
const SENHA_MAX = 200;
const SESSAO_DIAS = 30;
const MAX_FALHAS = 5;
const BLOQUEIO_MIN = 15;
const COOKIE = 'sid';

const PARAMS = { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };

async function gerarHash(senha) {
  const sal = crypto.randomBytes(16);
  const chave = await scrypt(senha.normalize('NFKC'), sal, 64, PARAMS);
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${sal.toString('base64')}$${chave.toString('base64')}`;
}

async function conferirSenha(senha, hash) {
  try {
    const [alg, N, r, p, salB64, chaveB64] = String(hash).split('$');
    if (alg !== 'scrypt') return false;
    const esperado = Buffer.from(chaveB64, 'base64');
    const chave = await scrypt(String(senha).normalize('NFKC'), Buffer.from(salB64, 'base64'), esperado.length, {
      N: Number(N), r: Number(r), p: Number(p), maxmem: 128 * 1024 * 1024,
    });
    return crypto.timingSafeEqual(chave, esperado);
  } catch {
    return false;
  }
}

// Usado quando o usuário não existe, para o tempo de resposta não revelar isso.
let hashFalso;
async function gastarTempo(senha) {
  hashFalso = hashFalso || (await gerarHash('senha-que-nao-existe'));
  await conferirSenha(senha, hashFalso);
}

function validarSenha(senha, usuario) {
  if (typeof senha !== 'string' || senha.length < SENHA_MIN) return `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`;
  if (senha.length > SENHA_MAX) return 'A senha é longa demais.';
  if (usuario && senha.toLowerCase() === String(usuario).toLowerCase()) return 'A senha não pode ser igual ao nome de usuário.';
  return null;
}

function normalizarUsuario(u) {
  return String(u || '').trim().toLowerCase();
}

function validarUsuario(u) {
  if (!/^[a-z0-9._-]{3,30}$/.test(u)) return 'O nome de usuário deve ter de 3 a 30 caracteres: letras sem acento, números, ponto, hífen ou sublinhado.';
  return null;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function lerCookie(req, nome) {
  const bruto = req.headers.cookie;
  if (!bruto) return null;
  for (const parte of bruto.split(';')) {
    const i = parte.indexOf('=');
    if (i > 0 && parte.slice(0, i).trim() === nome) return decodeURIComponent(parte.slice(i + 1).trim());
  }
  return null;
}

function cookieSeguro(req) {
  return req.secure || process.env.NODE_ENV === 'production';
}

function gravarCookie(req, res, token) {
  const partes = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${SESSAO_DIAS * 86400}`];
  if (cookieSeguro(req)) partes.push('Secure');
  res.setHeader('Set-Cookie', partes.join('; '));
}

function apagarCookie(req, res) {
  const partes = [`${COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (cookieSeguro(req)) partes.push('Secure');
  res.setHeader('Set-Cookie', partes.join('; '));
}

async function criarSessao(db, req, res, usuarioId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.query(
    `insert into sessoes (token_hash, usuario_id, expira_em) values ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token), usuarioId, SESSAO_DIAS],
  );
  gravarCookie(req, res, token);
}

async function usuarioDaSessao(db, req, res) {
  const token = lerCookie(req, COOKIE);
  if (!token || token.length > 100) return null;
  const th = hashToken(token);
  const { rows } = await db.query(
    `select u.id, u.usuario, u.nome, u.perfil, u.trocar_senha, u.email, u.whatsapp, s.expira_em,
            (extract(epoch from u.foto_em) * 1000)::bigint as foto_v, u.avatar_rato, u.avatar_cor
       from sessoes s join usuarios u on u.id = s.usuario_id
      where s.token_hash = $1 and s.expira_em > now() and u.ativo`,
    [th],
  );
  if (!rows[0]) return null;
  // Renova a sessão quando já passou da metade da validade, para quem usa todo dia não precisar entrar de novo.
  const resta = new Date(rows[0].expira_em).getTime() - Date.now();
  if (resta < (SESSAO_DIAS * 86400000) / 2) {
    await db.query(`update sessoes set expira_em = now() + make_interval(days => $2) where token_hash = $1`, [th, SESSAO_DIAS]);
    gravarCookie(req, res, token);
  }
  const { expira_em, ...u } = rows[0];
  return u;
}

async function encerrarSessao(db, req, res) {
  const token = lerCookie(req, COOKIE);
  if (token) await db.query('delete from sessoes where token_hash = $1', [hashToken(token)]);
  apagarCookie(req, res);
}

// Limite simples de tentativas por endereço (IP), em memória.
function criarLimitador({ max, janelaMs }) {
  const mapa = new Map();
  setInterval(() => {
    const agora = Date.now();
    for (const [k, v] of mapa) if (v.ate < agora) mapa.delete(k);
  }, 60000).unref();
  return {
    permitido(chave) {
      const agora = Date.now();
      let v = mapa.get(chave);
      if (!v || v.ate < agora) { v = { n: 0, ate: agora + janelaMs }; mapa.set(chave, v); }
      v.n += 1;
      return v.n <= max;
    },
  };
}

module.exports = {
  SENHA_MIN, MAX_FALHAS, BLOQUEIO_MIN,
  gerarHash, conferirSenha, gastarTempo, validarSenha, normalizarUsuario, validarUsuario,
  hashToken, criarSessao, usuarioDaSessao, encerrarSessao, apagarCookie, criarLimitador,
};
