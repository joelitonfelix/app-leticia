/* Study Rats — interface. Sem bibliotecas externas. */
'use strict';

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
class Cru { constructor(s) { this.s = s; } }
const cru = (s) => new Cru(s);
function paraHtml(v) {
  if (v instanceof Cru) return v.s;
  if (Array.isArray(v)) return v.map(paraHtml).join('');
  if (v === null || v === undefined || v === false || v === true) return '';
  return esc(v);
}
// Modelo de HTML: tudo que entra por ${...} é escapado, a não ser que já seja HTML montado por h``.
function h(partes, ...vals) {
  let o = '';
  partes.forEach((p, i) => { o += p; if (i < vals.length) o += paraHtml(vals[i]); });
  return new Cru(o);
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const partesData = (iso) => iso.split('-').map(Number);
const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const dataCurta = (iso) => { const [, m, d] = partesData(iso); return `${d} de ${MESES[m - 1]}`; };
function paraIso(dt) { return dt.toISOString().slice(0, 10); }
function somarDias(iso, n) { const [a, m, d] = partesData(iso); return paraIso(new Date(Date.UTC(a, m - 1, d + n))); }
function diasEntre(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
function diaDaSemana(iso) { const [a, m, d] = partesData(iso); return DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]; }
// "hoje", "ontem", "quinta" (na última semana) ou "3 de dezembro".
function diaRelativo(iso) {
  const n = diasEntre(iso, E.hoje);
  if (n === 0) return 'hoje';
  if (n === 1) return 'ontem';
  if (n > 1 && n < 7) return diaDaSemana(iso);
  return dataCurta(iso);
}
const plural = (n, um, varios) => (n === 1 ? `1 ${um}` : `${fmtNum(n)} ${varios}`);
function iniciais(nome) {
  const p = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '?';
  return ((p[0][0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0];
// Avatar de uma pessoa ({ id, nome, foto_v }): a foto de perfil, se houver; senão, as iniciais.
const avatar = (p, eu, extra = '') => (p.foto_v
  ? h`<span class="avatar avatar-foto ${extra}" aria-hidden="true"><img src="/api/usuarios/${p.id}/foto?v=${p.foto_v}" alt="" loading="lazy" decoding="async"></span>`
  : h`<span class="avatar ${eu ? 'avatar-eu' : ''} ${extra}" aria-hidden="true">${iniciais(p.nome)}</span>`);
function saudacao() {
  const hora = new Date().getHours();
  return hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
}
// Título como no projeto de referência: a primeira palavra em branco e o resto em cinza.
function tituloDoisTons(t) {
  const i = t.indexOf(' ');
  return i < 0 ? h`${t}` : h`${t.slice(0, i)} <span class="tom">${t.slice(i + 1)}</span>`;
}
const fmtNum = (n) => Number(n || 0).toLocaleString('pt-BR');
const pct = (acertos, base) => (base ? Math.round((acertos * 100) / base) : null);

// ---------- ícones ----------
const svg = (d, extra = '') => cru(`<svg class="ico" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`);
const ICO = {
  ranking: svg('<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3"/>'),
  mural: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>'),
  nova: svg('<path d="M12 5v14M5 12h14"/>'),
  eu: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  mais: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  voltar: svg('<path d="M15 5l-7 7 7 7"/>'),
  seta: svg('<path d="M9 5l7 7-7 7"/>'),
  coracao: svg('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z"/>'),
  fogo: svg('<path d="M12 22c4.4 0 7-3 7-7 0-4.5-3.5-7-4-11-2.5 2-4 4.5-4 7-1-1-1.5-2-1.5-3.5C7 9.5 5 12 5 15c0 4 2.6 7 7 7z"/>'),
  desafio: svg('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
  grafico: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  grupo: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M17.5 14.2A6.5 6.5 0 0 1 21.5 20"/>'),
  compartilhar: svg('<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M12 3v13M7 8l5-5 5 5"/>'),
  trofeu: svg('<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3"/>'),
  engrenagem: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  camera: svg('<path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/>'),
};

// ---------- estado e API ----------
const E = { eu: null, grupos: [], desafios: [], hoje: null, perfis: {}, senhaMin: 8, diasParaTras: 60, maxQuestoes: 2000, configurado: true };
const ehAdmin = () => E.eu && E.eu.perfil === 'admin';

// ---------- grupos ----------
// O grupo escolhido fica guardado no aparelho; se a pessoa saiu dele, vale o primeiro da lista.
function grupoAtual() {
  const id = Number(localStorage.getItem('grupo'));
  return E.grupos.find((g) => g.id === id) || E.grupos[0] || null;
}
const escolherGrupo = (id) => localStorage.setItem('grupo', String(id));
const ehDono = (g) => !!g && g.papel === 'dono';
// Atualiza os grupos e os desafios de todos eles (estes aparecem na barra da esquerda e em Mais).
async function atualizarGrupos() {
  [E.grupos, E.desafios] = await Promise.all([api('GET', '/api/grupos'), api('GET', '/api/desafios')]);
  const nav = $('#nav-desafios');
  if (nav) nav.innerHTML = paraHtml(blocoLateral());
}

// Desafios em andamento e os que vão começar, de todos os meus grupos.
const desafiosAtivos = () => E.desafios.filter((d) => d.situacao !== 'encerrado');
const linkDesafio = (d) => `#/ranking?periodo=desafio&desafio=${d.id}&grupo=${d.grupo_id}`;
function quandoDesafio(d) {
  if (d.situacao === 'futuro') return `começa em ${dataCurta(d.inicio)}`;
  const falta = diasEntre(E.hoje, d.fim);
  return falta === 0 ? 'último dia hoje' : (falta === 1 ? 'falta 1 dia' : `faltam ${falta} dias`);
}
function blocoMeusDesafios() {
  const lista = desafiosAtivos();
  const aberto = new URLSearchParams(location.hash.split('?')[1] || '');
  const atual = aberto.get('periodo') === 'desafio' ? Number(aberto.get('desafio')) : null;
  return h`
    <p class="nav-titulo">Meus desafios</p>
    ${lista.length ? h`<ul>${lista.map((d) => h`<li><a class="nav-desafio" href="${linkDesafio(d)}" ${d.id === atual ? cru('aria-current="page"') : ''}>
      ${ICO.desafio}<span><strong>${d.nome}</strong><small>${d.grupo_nome} · ${quandoDesafio(d)}</small></span></a></li>`)}</ul>`
      : h`<p class="nav-vazio">Nenhum desafio agora. <a href="#/desafios">Ver desafios</a></p>`}`;
}
// Barra da esquerda (computador e tablet): meus desafios e meus grupos, com o atalho para criar grupo.
function blocoLateral() {
  const aberto = location.hash.match(/^#\/grupo\/(\d+)/);
  const grupoAberto = aberto ? Number(aberto[1]) : null;
  return h`${blocoMeusDesafios()}
    <p class="nav-titulo nav-titulo-grupos">Meus grupos</p>
    ${E.grupos.length ? h`<ul>${E.grupos.map((g) => h`<li><a class="nav-desafio" href="#/grupo/${g.id}" ${g.id === grupoAberto ? cru('aria-current="page"') : ''}>
      ${ICO.grupo}<span><strong>${g.nome}</strong><small>${plural(g.membros, 'pessoa', 'pessoas')}${g.papel === 'dono' ? ' · você é dono' : ''}</small></span></a></li>`)}</ul>` : ''}
    <a class="nav-criar" href="#/grupos">${ICO.nova}<span>Criar grupo</span></a>`;
}
const linkConvite = (codigo) => `${location.origin}/#/convite/${codigo}`;

async function api(metodo, url, corpo) {
  const opt = { method: metodo, headers: { 'X-CSRF': '1' }, credentials: 'same-origin' };
  if (corpo instanceof FormData) opt.body = corpo;
  else if (corpo !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(corpo); }
  let r;
  try { r = await fetch(url, opt); } catch { throw new Error('Sem conexão com a internet. Confira e tente de novo.'); }
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(dados.erro || 'Ocorreu um erro. Tente de novo.');
    e.status = r.status;
    e.codigo = dados.codigo;
    if (dados.codigo === 'login') { E.eu = null; telaLogin(null); e.silencioso = true; }
    if (dados.codigo === 'trocar_senha') { telaTrocarSenhaObrigatoria(); e.silencioso = true; }
    throw e;
  }
  return dados;
}

function aviso(texto, tipo = 'ok') {
  const el = document.createElement('div');
  el.className = `aviso aviso-${tipo}`;
  el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  el.textContent = texto;
  const cx = $('#avisos');
  cx.append(el);
  while (cx.children.length > 3) cx.firstElementChild.remove();
  // Reabre a camada de avisos para ela ficar por cima de qualquer janela aberta.
  if (cx.showPopover) { try { cx.hidePopover(); } catch { /* já estava fechada */ } try { cx.showPopover(); } catch { /* sem suporte */ } }
  setTimeout(() => el.remove(), tipo === 'erro' ? 7000 : 3500);
}

async function proteger(fn, botao) {
  if (botao && botao.disabled) return;
  if (botao) botao.disabled = true;
  try { await fn(); } catch (e) {
    if (!e.silencioso) aviso(e.message || 'Ocorreu um erro.', 'erro');
    if (!(e instanceof Error) || e.constructor !== Error) console.error(e); // erros de programação vão para o console
  } finally { if (botao) botao.disabled = false; }
}

// ---------- janelas (dialog) ----------
function abrirJanela(conteudo, classe = '') {
  const d = document.createElement('dialog');
  d.className = `janela ${classe}`;
  d.innerHTML = paraHtml(conteudo);
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (ev) => { if (ev.target === d) d.close(); });
  d.showModal();
  return d;
}

function perguntar({ titulo, texto, botoes }) {
  return new Promise((resolver) => {
    const d = abrirJanela(h`
      <h2>${titulo}</h2>
      ${texto ? h`<p>${texto}</p>` : ''}
      <div class="botoes botoes-coluna">
        ${botoes.map((b) => h`<button type="button" class="botao ${b.estilo || 'secundario'}" data-valor="${b.valor}">${b.rotulo}</button>`)}
        <button type="button" class="botao texto" data-valor="">Cancelar</button>
      </div>`);
    let escolhido = null;
    d.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-valor]');
      if (b) { escolhido = b.dataset.valor || null; d.close(); }
    });
    d.addEventListener('close', () => resolver(escolhido));
  });
}

// ---------- moldura ----------
const NAV = [
  { rota: 'ranking', rotulo: 'Ranking', ico: ICO.ranking },
  { rota: 'mural', rotulo: 'Mural', ico: ICO.mural },
  { rota: 'registrar', rotulo: 'Registrar', rotuloLongo: 'Registrar questões', ico: ICO.nova, destaque: true },
  { rota: 'eu', rotulo: 'Eu', rotuloLongo: 'Meu desempenho', ico: ICO.eu },
  { rota: 'mais', rotulo: 'Mais', ico: ICO.mais, soCelular: true }, // no computador, o menu abre pelo nome lá embaixo
];
const GRUPO_DA_ROTA = { perfil: 'mais', registro: 'mural', editar: 'mural', usuarios: 'mais', desafios: 'mais', senha: 'mais', instalar: 'mais', grupos: 'mais', grupo: 'mais', convite: 'mais' };

function moldura(rota, { titulo, voltar, conteudo }) {
  const ativa = GRUPO_DA_ROTA[rota] || rota;
  $('#app').innerHTML = paraHtml(h`
    <a class="pular" href="#conteudo">Ir para o conteúdo</a>
    <nav class="nav" aria-label="Principal">
      <div class="marca"><span class="marca-selo" aria-hidden="true"></span>Study Rats</div>
      ${NAV.map((n) => h`
        <a href="#/${n.rota}" class="nav-item ${n.destaque ? 'nav-destaque' : ''} ${n.soCelular ? 'so-celular' : ''}" ${n.rota === ativa ? cru('aria-current="page"') : ''}>
          ${n.ico}<span class="curto">${n.rotulo}</span><span class="longo">${n.rotuloLongo || n.rotulo}</span>
        </a>`)}
      <div class="nav-desafios" id="nav-desafios">${blocoLateral()}</div>
      <a class="nav-quem" href="#/mais" ${ativa === 'mais' ? cru('aria-current="page"') : ''}>${avatar(E.eu, true)}<span>${E.eu.nome}<br><small>Configurações</small></span>${ICO.engrenagem}</a>
    </nav>
    <main id="conteudo" tabindex="-1">
      <header class="topo">
        ${voltar ? h`<a class="voltar" href="${voltar}" aria-label="Voltar">${ICO.voltar}</a>` : ''}
        <h1>${tituloDoisTons(titulo)}</h1>
      </header>
      <div id="tela">${conteudo}</div>
    </main>`);
  document.title = `${titulo} | Study Rats`;
  window.scrollTo(0, 0);
}

// Fileira de grupos no alto do ranking, do mural e dos desafios: toca para trocar de grupo.
function trocaGrupo() {
  const atual = grupoAtual();
  return h`<div class="grupos-chips" role="group" aria-label="Grupo">
    ${E.grupos.map((g) => h`<button type="button" class="chip" data-acao="escolher-grupo" data-id="${g.id}" aria-pressed="${g.id === atual.id ? 'true' : 'false'}">${g.nome}</button>`)}
    <a class="chip chip-mais" href="#/grupos">${ICO.nova}<span>Grupo</span></a>
  </div>`;
}

const semGrupo = h`<div class="vazio-grande">
  <p><strong>Você ainda não está em nenhum grupo.</strong></p>
  <p>Crie um grupo e convide os amigos com o código, ou entre no grupo de alguém com o código que te passaram.</p>
  <div class="botoes"><a class="botao primario" href="#/grupos">Criar ou entrar em um grupo</a></div>
</div>`;

// Vai para outra tela sem deixar a anterior no botão "voltar" do navegador (usado depois de salvar ou excluir).
function ir(hash) {
  if (location.hash === hash) return navegar();
  location.replace(hash);
}

const carregando = h`<p class="carregando">Carregando…</p>`;

// Mostra o conteúdo da tela. As barras recebem a largura por aqui (a política de segurança não aceita style no HTML).
function pintar(conteudo) {
  $('#tela').innerHTML = paraHtml(conteudo);
  $$('[data-largura]', $('#tela')).forEach((el) => { el.style.width = `${el.dataset.largura}%`; });
}

function campoSenha(nome, rotulo, auto, dica) {
  return h`
    <label class="campo"><span>${rotulo}</span>
      <span class="senha-linha">
        <input type="password" name="${nome}" required autocomplete="${auto}" ${auto === 'new-password' ? cru(`minlength="${E.senhaMin}"`) : ''}>
        <button type="button" class="botao texto" data-acao="ver-senha" aria-label="Mostrar ou esconder a senha">Mostrar</button>
      </span>
      ${dica ? h`<small>${dica}</small>` : ''}
    </label>`;
}

// ---------- telas de acesso ----------
function telaSolta(conteudo) {
  $('#app').innerHTML = paraHtml(h`<main class="solta"><div class="solta-caixa">
    <a class="marca marca-grande" href="#/"><span class="marca-selo" aria-hidden="true"></span>Study Rats</a>
    ${conteudo}</div></main>`);
  const primeiro = $('#app input');
  if (primeiro) primeiro.focus();
}

// Código de convite que veio no endereço (#/convite/CODIGO), se houver.
function conviteNoEndereco() {
  const m = location.hash.match(/^#\/convite\/([A-Za-z0-9-]{4,12})/);
  return m ? m[1].toUpperCase() : null;
}

// Quem não entrou: página inicial (#/), entrar (#/entrar), criar conta (#/criar-conta) ou convite (#/convite/CODIGO).
function telaEntrar() {
  if (!E.configurado) { telaPrimeiroAcesso(); return; }
  const convite = conviteNoEndereco();
  if (convite) { telaCadastro(convite); return; }
  const [caminho, consulta] = location.hash.replace(/^#\/?/, '').split('?');
  if (caminho === 'criar-conta') { telaCadastro(null); return; }
  if (caminho === 'entrar') { telaLogin(new URLSearchParams(consulta || '').get('convite')); return; }
  telaInicio();
}

function telaPrimeiroAcesso() {
  document.title = 'Primeiro acesso | Study Rats';
  telaSolta(h`
    <h1>Primeiro acesso</h1>
    <p>Crie a conta da administradora e o primeiro grupo. Depois, é só mandar o link do site para os amigos.</p>
    <form data-form="primeiro-acesso" novalidate>
      <label class="campo"><span>Seu nome</span><input name="nome" required maxlength="80" autocomplete="name"></label>
      <label class="campo"><span>Nome de usuário</span><input name="usuario" required maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false"><small>Sem espaços nem acentos. Exemplo: leticia</small></label>
      ${campoSenha('senha', 'Senha', 'new-password', `No mínimo ${E.senhaMin} caracteres.`)}
      ${campoSenha('senha2', 'Repita a senha', 'new-password')}
      <label class="campo"><span>Nome do grupo</span><input name="grupo" required maxlength="60" autocomplete="off" placeholder="Ex.: Amigas do cursinho"></label>
      <button type="submit" class="botao primario largo">Começar</button>
    </form>`);
}

// Página de apresentação para quem recebeu o link do site.
function telaInicio() {
  document.title = 'Study Rats: ranking de questões entre amigos';
  const passo = (n, titulo, texto) => h`<li><span class="inicio-n">${n}</span><div><strong>${titulo}</strong><p>${texto}</p></div></li>`;
  const recurso = (ico, titulo, texto) => h`<li>${ico}<div><strong>${titulo}</strong><p>${texto}</p></div></li>`;
  const demo = (pos, nome, num, largura, eu) => h`
    <div class="rank ${eu ? 'rank-eu' : ''} ${pos === 1 ? 'rank-lider' : ''}">
      ${medalha(pos)}${avatar({ nome }, eu)}
      <span class="rank-meio"><span class="rank-nome">${nome}${eu ? h` <small>você</small>` : ''}</span>
        <span class="barra"><span data-largura="${largura}"></span></span></span>
      <span class="rank-num"><strong>${num}</strong><small>questões</small></span>
    </div>`;
  $('#app').innerHTML = paraHtml(h`<main class="inicio">
    <header class="inicio-topo">
      <div class="marca"><span class="marca-selo" aria-hidden="true"></span>Study Rats</div>
      <a class="botao secundario" href="#/entrar">Entrar</a>
    </header>
    <section class="inicio-hero">
      <p class="inicio-selo">Ranking de questões entre amigos</p>
      <h1>Estude junto. <span class="tom">Compare as questões com os amigos.</span></h1>
      <p class="inicio-texto">Registre quantas questões você fez, com uma foto para comprovar, e veja quem está na frente nos últimos 7 dias, nos últimos 30 e em cada desafio.</p>
      <div class="botoes botoes-coluna">
        <a class="botao primario grande" href="#/criar-conta">Criar minha conta</a>
        <a class="botao secundario grande" href="#/entrar">Já tenho conta</a>
      </div>
    </section>
    <figure class="inicio-demo" aria-label="Exemplo de ranking">
      <figcaption>Últimos 7 dias</figcaption>
      ${demo(1, 'Ana', 312, 100)}${demo(2, 'Letícia', 287, 92, true)}${demo(3, 'Bruno', 190, 61)}
    </figure>
    <h2 class="inicio-h2">Como <span class="tom">funciona</span></h2>
    <ol class="inicio-passos">
      ${passo(1, 'Crie a sua conta', 'Só nome, usuário e senha. Leva um minuto.')}
      ${passo(2, 'Monte o seu grupo', 'Crie um grupo e mande o código para os amigos, ou entre no grupo de alguém.')}
      ${passo(3, 'Registre e compare', 'A cada bloco de questões, tire uma foto e registre. O ranking atualiza na hora.')}
    </ol>
    <h2 class="inicio-h2">O que <span class="tom">tem</span></h2>
    <ul class="inicio-recursos">
      ${recurso(ICO.ranking, 'Ranking', '7 dias, 30 dias e desafios com data para acabar e meta.')}
      ${recurso(ICO.mural, 'Mural com fotos', 'Veja os registros dos amigos e curta.')}
      ${recurso(ICO.fogo, 'Sequência de dias', 'Quantos dias seguidos você estudou e quanto acertou.')}
      ${recurso(ICO.grupo, 'Vários grupos', 'Turma do cursinho, amigas da faculdade: as suas questões contam em todos.')}
    </ul>
    <section class="inicio-fim">
      <h2>Bora começar?</h2>
      <p>É de graça e funciona no navegador. Dá para instalar no celular como aplicativo.</p>
      <a class="botao claro grande" href="#/criar-conta">Criar minha conta</a>
    </section>
  </main>`);
  $$('[data-largura]', $('#app')).forEach((el) => { el.style.width = `${el.dataset.largura}%`; });
  window.scrollTo(0, 0);
}

function telaLogin(convite) {
  document.title = 'Entrar | Study Rats';
  telaSolta(h`
    <h1>Entrar</h1>
    ${convite ? h`<p>Entre na sua conta para aceitar o convite.</p>` : ''}
    <form data-form="entrar" ${convite ? cru(`data-convite="${esc(convite)}"`) : ''} novalidate>
      <label class="campo"><span>Usuário</span><input name="usuario" required autocomplete="username" autocapitalize="none" spellcheck="false"></label>
      ${campoSenha('senha', 'Senha', 'current-password')}
      <button type="submit" class="botao primario largo">Entrar</button>
    </form>
    <div class="botoes botoes-coluna">
      <a class="botao secundario" href="${convite ? `#/convite/${convite}` : '#/criar-conta'}">Ainda não tenho conta</a>
    </div>
    <p class="nota">Esqueceu a senha? Peça à administradora para criar uma nova.</p>`);
}

// Criar conta. O código de convite é opcional: sem ele, a pessoa cria ou entra num grupo depois.
function telaCadastro(codigo) {
  document.title = 'Criar conta | Study Rats';
  telaSolta(h`
    <h1>Criar conta</h1>
    <p id="convite-info">${codigo ? 'Conferindo o convite…' : 'Leva um minuto. Depois você cria um grupo ou entra no grupo dos amigos.'}</p>
    <form data-form="cadastro" novalidate>
      <label class="campo"><span>Seu nome</span><input name="nome" required maxlength="80" autocomplete="name"></label>
      <label class="campo"><span>Nome de usuário</span><input name="usuario" required maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false"><small>Sem espaços nem acentos. É o que você vai digitar para entrar.</small></label>
      ${campoSenha('senha', 'Senha', 'new-password', `No mínimo ${E.senhaMin} caracteres.`)}
      ${campoSenha('senha2', 'Repita a senha', 'new-password')}
      <label class="campo"><span>Código de convite <small>(opcional)</small></span><input name="codigo" maxlength="9" value="${codigo || ''}" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Ex.: K7M2QX" class="campo-codigo"><small>Se um amigo te mandou um código, coloque aqui para entrar direto no grupo dele.</small></label>
      <button type="submit" class="botao primario largo">${codigo ? 'Criar conta e entrar no grupo' : 'Criar conta'}</button>
    </form>
    <div class="botoes botoes-coluna"><a class="botao secundario" href="${codigo ? `#/entrar?convite=${codigo}` : '#/entrar'}">Já tenho conta</a></div>
    ${codigo ? '' : h`<p class="nota"><a href="#/">Voltar para o início</a></p>`}`);
  if (codigo) {
    api('GET', `/api/convite/${encodeURIComponent(codigo)}`)
      .then((c) => { const el = $('#convite-info'); if (el) el.textContent = `Você recebeu um convite para o grupo "${c.nome}" (${plural(c.membros, 'pessoa', 'pessoas')}).`; })
      .catch((e) => { const el = $('#convite-info'); if (el) el.textContent = e.message; });
  }
}

function telaTrocarSenhaObrigatoria() {
  document.title = 'Criar senha | Study Rats';
  telaSolta(h`
    <h1>Crie a sua senha</h1>
    <p>A senha que você recebeu é provisória. Escolha agora uma senha só sua.</p>
    <form data-form="senha" data-obrigatoria="1" novalidate>
      ${campoSenha('atual', 'Senha provisória', 'current-password')}
      ${campoSenha('nova', 'Senha nova', 'new-password', `No mínimo ${E.senhaMin} caracteres.`)}
      ${campoSenha('nova2', 'Repita a senha nova', 'new-password')}
      <button type="submit" class="botao primario largo">Salvar senha</button>
    </form>
    <p class="nota"><button type="button" class="botao texto" data-acao="sair">Sair</button></p>`);
}

// ---------- Ranking ----------
const PERIODOS = [
  { id: '7', rotulo: '7 dias' },
  { id: 'mes', rotulo: 'Mês' },
  { id: '30', rotulo: '30 dias' },
  { id: 'desafio', rotulo: 'Desafio' },
];
const nomeDoMes = (iso) => { const [a, m] = partesData(iso); return `${MESES[m - 1][0].toUpperCase()}${MESES[m - 1].slice(1)} de ${a}`; };
const SITUACAO_DESAFIO = { andamento: 'Em andamento', futuro: 'Ainda vai começar', encerrado: 'Encerrado' };

function textoPeriodo(r) {
  if (r.periodo === '7') return `Últimos 7 dias, de ${dataCurta(r.de)} até hoje`;
  if (r.periodo === '30') return `Últimos 30 dias, de ${dataCurta(r.de)} até hoje`;
  if (r.periodo === 'mes') {
    const falta = diasEntre(r.hoje, r.ate);
    return `${nomeDoMes(r.de)}, ${falta === 0 ? 'último dia do mês' : `${plural(falta, 'dia', 'dias')} para acabar o mês`}`;
  }
  const d = r.desafio;
  const falta = diasEntre(r.hoje, d.fim);
  let quando;
  if (r.hoje < d.inicio) quando = `começa em ${dataCurta(d.inicio)}`;
  else if (falta < 0) quando = `encerrado em ${dataCurta(d.fim)}`;
  else if (falta === 0) quando = 'último dia hoje';
  else quando = `${plural(falta, 'dia restante', 'dias restantes')}`;
  return `${dataBr(d.inicio)} a ${dataBr(d.fim)}, ${quando}`;
}

function medalha(pos) {
  if (pos > 3) return h`<span class="posicao">${pos}º</span>`;
  return h`<span class="posicao medalha medalha-${pos}" aria-label="${pos}º lugar">${pos}</span>`;
}

function linhaRanking(l, lider, meta) {
  const p = pct(l.acertos, l.base_acertos);
  const eu = l.usuario_id === E.eu.id;
  const base = meta || lider || 1;
  const largura = Math.min(100, Math.round((l.questoes * 100) / base));
  const detalhes = [
    l.dias ? plural(l.dias, 'dia estudado', 'dias estudados') : 'nenhum registro',
    p != null ? `${p}% de acertos` : null,
    l.hoje ? `+${fmtNum(l.hoje)} hoje` : null,
  ].filter(Boolean).join(' · ');
  return h`
    <li><a class="rank ${eu ? 'rank-eu' : ''} ${l.posicao === 1 && l.questoes ? 'rank-lider' : ''}" href="#/pessoa/${l.usuario_id}">
      ${medalha(l.posicao)}
      ${avatar({ id: l.usuario_id, nome: l.nome, foto_v: l.foto_v }, eu)}
      <span class="rank-meio">
        <span class="rank-nome">${l.nome}${eu ? h` <small>você</small>` : ''}</span>
        <span class="barra" aria-hidden="true"><span data-largura="${largura}"></span></span>
        <span class="rank-detalhe">${detalhes}${meta ? ` · ${Math.min(100, Math.round((l.questoes * 100) / meta))}% da meta` : ''}</span>
      </span>
      <span class="rank-num"><strong>${fmtNum(l.questoes)}</strong><small>questões</small></span>
    </a></li>`;
}

// Pódio do desafio encerrado: 2º, 1º e 3º lado a lado, com as métricas de cada um.
function podio(r) {
  const meta = r.meta;
  const vencedores = r.linhas.filter((l) => l.questoes > 0).slice(0, 3);
  const degrau = (l, i) => {
    const p = pct(l.acertos, l.base_acertos);
    const eu = l.usuario_id === E.eu.id;
    return h`
      <li class="podio-lugar podio-${i + 1}">
        <a href="#/pessoa/${l.usuario_id}" class="podio-pessoa">
          ${i === 0 ? h`<span class="podio-coroa" aria-hidden="true">${ICO.trofeu}</span>` : ''}
          ${avatar({ id: l.usuario_id, nome: l.nome, foto_v: l.foto_v }, eu, 'podio-avatar')}
          <strong class="podio-nome">${primeiroNome(l.nome)}${eu ? h` <small>você</small>` : ''}</strong>
          <span class="podio-questoes"><b>${fmtNum(l.questoes)}</b> questões</span>
          <span class="podio-metricas">
            ${p != null ? h`<span>${p}% de acertos</span>` : ''}
            <span>${plural(l.dias, 'dia', 'dias')} de estudo</span>
            ${meta ? h`<span>${Math.round((l.questoes * 100) / meta)}% da meta</span>` : ''}
          </span>
        </a>
        <span class="podio-degrau" aria-label="${l.posicao}º lugar"><span class="medalha medalha-${Math.min(l.posicao, 3)}">${l.posicao}</span></span>
      </li>`;
  };
  if (!vencedores.length) return h`<section class="podio-caixa"><p class="podio-titulo">${ICO.trofeu}<span>Desafio encerrado</span></p>
    <p class="suave">Ninguém registrou questões neste desafio.</p></section>`;
  const minha = r.linhas.find((l) => l.usuario_id === E.eu.id);
  const bateram = meta ? r.linhas.filter((l) => l.questoes >= meta).length : 0;
  return h`
    <section class="podio-caixa">
      <p class="podio-titulo">${ICO.trofeu}<span>Desafio encerrado · resultado final</span></p>
      <h2 class="podio-desafio">${r.desafio.nome}</h2>
      <p class="podio-vencedor">${vencedores.filter((l) => l.posicao === 1).map((l) => primeiroNome(l.nome)).join(' e ')} ${vencedores.filter((l) => l.posicao === 1).length > 1 ? 'venceram' : 'venceu'}!</p>
      <ol class="podio">${vencedores.map(degrau)}</ol>
      <p class="podio-resumo">${fmtNum(r.total)} questões no grupo${meta ? ` · ${plural(bateram, 'pessoa bateu', 'pessoas bateram')} a meta de ${fmtNum(meta)}` : ''}${minha && minha.questoes ? ` · você ficou em ${minha.posicao}º lugar` : ''}</p>
    </section>`;
}

async function telaRanking(par) {
  // Link de um desafio (barra da esquerda, Mais) traz o grupo dele: passa a ser o grupo escolhido.
  if (par.get('grupo')) escolherGrupo(Number(par.get('grupo')));
  const periodo = PERIODOS.some((p) => p.id === par.get('periodo')) ? par.get('periodo') : (sessionStorage.getItem('periodo') || '7');
  sessionStorage.setItem('periodo', periodo);
  moldura('ranking', { titulo: 'Ranking', conteudo: carregando });
  await atualizarGrupos();
  const g = grupoAtual();
  if (!g) { pintar(semGrupo); return; }
  let desafios = [];
  let desafioId = null;
  if (periodo === 'desafio') {
    desafios = await api('GET', `/api/desafios?grupo=${g.id}`);
    // O desafio do endereço pode ser de outro grupo (depois de trocar de grupo): aí vale o primeiro deste.
    const pedido = Number(par.get('desafio'));
    desafioId = desafios.some((d) => d.id === pedido) ? pedido : ((desafios[0] && desafios[0].id) || null);
  }
  const seletor = h`
    <div class="segmentos" role="group" aria-label="Período do ranking">
      ${PERIODOS.map((p) => h`<a href="#/ranking?periodo=${p.id}" class="segmento" ${p.id === periodo ? cru('aria-current="true"') : ''}>${p.rotulo}</a>`)}
    </div>`;

  if (periodo === 'desafio' && !desafioId) {
    pintar(h`${trocaGrupo()}${seletor}
      <div class="vazio-grande">
        <p><strong>Nenhum desafio neste grupo ainda.</strong></p>
        <p>Um desafio é uma competição com data de início e fim (por exemplo, "Reta final até a prova").</p>
        ${ehDono(g) ? h`<div class="botoes"><a class="botao primario" href="#/desafios">Criar desafio</a></div>` : h`<p class="suave">Peça a quem é dono do grupo para criar um.</p>`}
      </div>`);
    return;
  }

  const q = periodo === 'desafio' ? `periodo=desafio&desafio=${desafioId}` : `periodo=${periodo}`;
  const r = await api('GET', `/api/ranking?grupo=${g.id}&${q}`);
  const minha = r.linhas.find((l) => l.usuario_id === E.eu.id);
  const lider = r.linhas[0] ? r.linhas[0].questoes : 0;
  const meta = r.meta;
  let frase = '';
  if (minha) {
    if (!minha.questoes) frase = 'Registre questões para entrar no ranking.';
    else if (minha.posicao === 1) frase = r.linhas.length > 1 ? 'Você está na liderança. Continue assim!' : 'Você está na frente. Chame os amigos!';
    else {
      const acima = r.linhas.filter((l) => l.questoes > minha.questoes).pop();
      if (acima) frase = `Faltam ${plural(acima.questoes - minha.questoes + 1, 'questão', 'questões')} para passar ${primeiroNome(acima.nome)}.`;
    }
  }
  const rotulo = r.desafio ? `Suas questões em ${r.desafio.nome}`
    : r.periodo === 'mes' ? `Suas questões em ${MESES[partesData(r.de)[1] - 1]}` : `Suas questões nos últimos ${r.periodo} dias`;
  const feitas = minha ? minha.questoes : 0;
  const pctMeta = meta ? Math.round((feitas * 100) / meta) : 0;
  const encerrado = r.desafio && r.hoje > r.desafio.fim;
  pintar(h`
    ${trocaGrupo()}
    ${encerrado ? podio(r) : ''}
    <section class="destaque ${encerrado ? 'some' : ''}">
      <div class="destaque-topo">
        <a href="#/perfil" class="destaque-perfil" aria-label="Foto de perfil">${avatar(E.eu, true, 'avatar-claro')}</a>
        <p class="destaque-ola"><small>${saudacao()},</small><strong>${primeiroNome(E.eu.nome)}</strong></p>
        ${minha && minha.questoes ? h`<span class="chip-claro">${minha.posicao}º lugar</span>` : ''}
      </div>
      <p class="destaque-rotulo">${rotulo}</p>
      <p class="destaque-num">${fmtNum(minha ? minha.questoes : 0)}</p>
      ${frase ? h`<p class="destaque-sub">${frase}</p>` : ''}
      ${meta ? h`<div class="destaque-meta">
        <span class="barra barra-clara" aria-hidden="true"><span data-largura="${Math.min(100, pctMeta)}"></span></span>
        <small>${pctMeta >= 100 ? `Meta de ${fmtNum(meta)} batida!` : `${pctMeta}% da meta de ${fmtNum(meta)} · faltam ${fmtNum(meta - feitas)}`}</small>
      </div>` : ''}
      <nav class="destaque-acoes" aria-label="Atalhos">
        <a href="#/registrar">${ICO.nova}<span>Registrar</span></a>
        <a href="#/mural">${ICO.mural}<span>Mural</span></a>
        <a href="#/desafios">${ICO.desafio}<span>Desafios</span></a>
        <a href="#/grupo/${g.id}">${ICO.grupo}<span>Grupo</span></a>
      </nav>
    </section>
    ${seletor}
    ${periodo === 'desafio' && desafios.length > 1 ? h`
      <label class="campo campo-desafio"><span class="so-leitor">Desafio</span>
        <select data-acao-mudar="escolher-desafio">
          ${desafios.map((d) => h`<option value="${d.id}" ${d.id === desafioId ? cru('selected') : ''}>${d.nome} (${SITUACAO_DESAFIO[d.situacao].toLowerCase()})</option>`)}
        </select>
      </label>` : ''}
    <div class="secao-topo"><h2>${encerrado ? 'Classificação final' : 'Classificação'}</h2><span>${fmtNum(r.total)} questões no grupo</span></div>
    <p class="periodo">${textoPeriodo(r)}${meta ? ` · meta de ${fmtNum(meta)} por pessoa` : ''}</p>
    <ol class="ranking">${r.linhas.map((l) => linhaRanking(l, lider, meta))}</ol>
    ${r.linhas.length < 2 ? h`<div class="vazio-grande"><p><strong>O ranking fica mais divertido com os amigos.</strong></p>
      <p>Mande o código <strong class="codigo-curto">${g.codigo}</strong> para eles entrarem no grupo.</p>
      <div class="botoes"><button type="button" class="botao primario" data-acao="convidar" data-codigo="${g.codigo}" data-nome="${g.nome}">${ICO.compartilhar} Convidar amigos</button></div></div>` : ''}
    ${r.desafio ? h`
      <h2 class="titulo-secao">Check-ins do desafio</h2>
      <ul class="feed" id="posts"></ul>
      ${botaoMais(`grupo=${g.id}&de=${r.desafio.inicio}&ate=${r.desafio.fim}`)}` : ''}`);
  if (r.desafio) {
    const n = await carregarRegistros($('#posts'), `grupo=${g.id}&de=${r.desafio.inicio}&ate=${r.desafio.fim}`, {});
    if (!n) $('#posts').outerHTML = paraHtml(h`<p class="vazio">Ninguém fez check-in neste desafio ainda.</p>`);
  }
}

// ---------- Feed de check-ins (mural, desafio, página da pessoa) ----------
// Cada registro numa linha compacta: quem, quantas questões, detalhes e a foto pequena ao lado.
function cartaoRegistro(r, { semNome } = {}) {
  const p = pct(r.acertos, r.acertos == null ? 0 : r.quantidade);
  const pessoa = { id: r.usuario_id, nome: r.nome, foto_v: r.foto_v };
  const detalhe = p != null ? `${p}% de acertos` : '';
  return h`
    <li class="checkin" data-registro="${r.id}">
      ${semNome ? '' : h`<a href="#/pessoa/${r.usuario_id}" class="checkin-avatar" tabindex="-1">${avatar(pessoa, r.usuario_id === E.eu.id)}</a>`}
      <div class="checkin-corpo">
        ${semNome ? '' : h`<a href="#/pessoa/${r.usuario_id}" class="checkin-nome">${r.nome}</a>`}
        <p class="checkin-num"><strong>${fmtNum(r.quantidade)}</strong> ${r.quantidade === 1 ? 'questão' : 'questões'}</p>
        ${detalhe ? h`<p class="checkin-detalhe">${detalhe}</p>` : ''}
        ${r.observacao ? h`<p class="checkin-obs">${r.observacao}</p>` : ''}
      </div>
      ${botaoCurtir(r)}
      <a class="checkin-foto" href="#/registro/${r.id}" aria-label="Ver a foto e os detalhes">
        <img src="/api/registros/${r.id}/miniatura?v=${encodeURIComponent(r.atualizado_em)}" alt="" loading="lazy" decoding="async">
        ${r.tem_foto2 ? h`<span class="checkin-mais" aria-label="2 fotos">+1</span>` : ''}
      </a>
    </li>`;
}

// "Hoje", "Ontem", "Sexta, 4 de dezembro".
function tituloDia(iso) {
  const n = diasEntre(iso, E.hoje);
  if (n === 0) return 'Hoje';
  if (n === 1) return 'Ontem';
  const s = `${diaDaSemana(iso)}, ${dataCurta(iso)}`;
  return s[0].toUpperCase() + s.slice(1);
}

const botaoMais = (consulta, semNome) => h`<div class="botoes feed-mais"><button type="button" class="botao secundario" data-acao="mais-registros" data-consulta="${consulta}" ${semNome ? cru('data-sem-nome="1"') : ''} hidden>Ver mais</button></div>`;

function botaoCurtir(r) {
  return h`<button type="button" class="curtir" data-acao="curtir" data-id="${r.id}" aria-pressed="${r.eu_curti ? 'true' : 'false'}" aria-label="Curtir">
    ${ICO.coracao}<span class="curtir-n">${r.curtidas || ''}</span></button>`;
}

// Carrega uma página do feed, com o título de cada dia. Ao rolar até o fim, a próxima página vem sozinha.
let observadorFeed = null;
async function carregarRegistros(lista, consulta, opcoes) {
  const r = await api('GET', `/api/registros?${consulta}`);
  let ultimoDia = lista.dataset.ultimoDia || '';
  const partes = [];
  for (const x of r.registros) {
    if (x.dia !== ultimoDia) { partes.push(h`<li class="feed-dia">${tituloDia(x.dia)}</li>`); ultimoDia = x.dia; }
    partes.push(cartaoRegistro(x, opcoes));
  }
  lista.dataset.ultimoDia = ultimoDia;
  lista.insertAdjacentHTML('beforeend', paraHtml(partes));
  const botao = lista.parentElement.querySelector('[data-acao="mais-registros"]');
  if (botao) {
    botao.hidden = !r.mais;
    if (r.proximo) botao.dataset.antes = r.proximo;
    if (observadorFeed) observadorFeed.disconnect();
    if (r.mais && 'IntersectionObserver' in window) {
      observadorFeed = new IntersectionObserver((itens) => {
        if (itens.some((i) => i.isIntersecting) && document.body.contains(botao) && !botao.hidden && !botao.disabled) botao.click();
      }, { rootMargin: '600px 0px' });
      observadorFeed.observe(botao);
    }
  }
  return r.registros.length;
}

async function telaMural() {
  moldura('mural', { titulo: 'Mural', conteudo: carregando });
  await atualizarGrupos();
  const g = grupoAtual();
  if (!g) { pintar(semGrupo); return; }
  pintar(h`
    ${trocaGrupo()}
    <ul class="feed" id="posts"></ul>
    ${botaoMais(`grupo=${g.id}`)}`);
  const n = await carregarRegistros($('#posts'), `grupo=${g.id}`, {});
  if (!n) {
    $('#posts').outerHTML = paraHtml(h`<div class="vazio-grande"><p><strong>Ninguém do grupo registrou questões ainda.</strong></p>
      <p>Seja a primeira pessoa: tire uma foto das questões feitas e registre.</p>
      <div class="botoes"><a class="botao primario" href="#/registrar">Registrar questões</a></div></div>`);
  }
}

// ---------- Registro ----------
async function telaRegistro(par, id) {
  moldura('registro', { titulo: 'Registro', voltar: '#/mural', conteudo: carregando });
  const r = await api('GET', `/api/registros/${id}`);
  const p = pct(r.acertos, r.acertos == null ? 0 : r.quantidade);
  const meu = r.usuario_id === E.eu.id;
  $('#tela').innerHTML = paraHtml(h`
    <article class="ficha">
      <header class="post-topo">${avatar({ id: r.usuario_id, nome: r.nome, foto_v: r.foto_v }, meu)}<a href="#/pessoa/${r.usuario_id}" class="post-nome">${r.nome}</a><span class="suave">${diaDaSemana(r.dia)}, ${dataBr(r.dia)}</span></header>
      <a href="/api/registros/${r.id}/foto?v=${encodeURIComponent(r.atualizado_em)}" target="_blank" rel="noopener" class="ficha-foto">
        <img src="/api/registros/${r.id}/foto?v=${encodeURIComponent(r.atualizado_em)}" alt="Foto de comprovação de ${r.nome}">
      </a>
      ${r.tem_foto2 ? h`<a href="/api/registros/${r.id}/foto2?v=${encodeURIComponent(r.atualizado_em)}" target="_blank" rel="noopener" class="ficha-foto ficha-foto-2">
        <img src="/api/registros/${r.id}/foto2?v=${encodeURIComponent(r.atualizado_em)}" alt="Segunda foto de ${r.nome}" loading="lazy">
      </a>` : ''}
      <div class="post-corpo">
        <p class="ficha-num"><strong>${fmtNum(r.quantidade)}</strong> ${r.quantidade === 1 ? 'questão' : 'questões'}</p>
        <dl class="dados">
          ${p != null ? h`<div><dt>Acertos</dt><dd>${r.acertos} de ${r.quantidade} (${p}%)</dd></div>` : ''}
          ${r.observacao ? h`<div><dt>Observação</dt><dd class="quebra">${r.observacao}</dd></div>` : ''}
        </dl>
        ${botaoCurtir(r)}
        ${r.quem_curtiu.length ? h`<p class="nota">Curtido por ${r.quem_curtiu.join(', ')}.</p>` : ''}
      </div>
    </article>
    ${meu || ehAdmin() ? h`<div class="botoes">
      ${meu && r.dia >= somarDias(E.hoje, -1) ? h`<a class="botao secundario" href="#/editar/${r.id}">Alterar</a>` : ''}
      <button type="button" class="botao secundario perigo" data-acao="excluir-registro" data-id="${r.id}">Excluir</button>
    </div>` : ''}`);
}

// Reduz a foto no próprio aparelho antes de enviar (economiza internet e espaço no banco).
function carregarImagem(arquivo) {
  return new Promise((resolver, rejeitar) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolver(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rejeitar(new Error('Não foi possível abrir essa foto. Tente tirar a foto pela câmera ou escolher outra imagem.')); };
    img.src = url;
  });
}
function reduzir(img, maxLado, qualidade) {
  const escala = Math.min(1, maxLado / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * escala));
  c.height = Math.max(1, Math.round(img.naturalHeight * escala));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((resolver, rejeitar) => c.toBlob((b) => (b ? resolver(b) : rejeitar(new Error('Não foi possível preparar a foto.'))), 'image/jpeg', qualidade));
}


async function telaFormRegistro(par, id) {
  const editando = !!id;
  moldura(editando ? 'editar' : 'registrar', { titulo: editando ? 'Alterar registro' : 'Registrar questões', voltar: editando ? `#/registro/${id}` : null, conteudo: carregando });
  let r = { dia: E.hoje, quantidade: '', acertos: '', observacao: '' };
  if (editando) {
    r = await api('GET', `/api/registros/${id}`);
    if (r.usuario_id !== E.eu.id) { ir(`#/registro/${id}`); return; }
  }
  // Um check-in por dia, só de hoje ou de ontem: vê quais desses dias já têm registro.
  const ontem = somarDias(E.hoje, -1);
  if (editando && r.dia < ontem) {
    pintar(h`<div class="vazio-grande"><p><strong>Esse dia já fechou.</strong></p>
      <p>Só dá para alterar os registros de hoje e de ontem.</p>
      <div class="botoes"><a class="botao secundario" href="#/registro/${id}">Voltar ao registro</a></div></div>`);
    return;
  }
  const meus = (await api('GET', `/api/registros?usuario=${E.eu.id}&de=${ontem}&ate=${E.hoje}`)).registros;
  const ocupado = {};
  for (const x of meus) if (x.id !== Number(id)) ocupado[x.dia] = x.id;
  const dias = [{ dia: E.hoje, rotulo: 'Hoje' }, { dia: ontem, rotulo: 'Ontem' }];
  if (!editando && ocupado[E.hoje] && ocupado[ontem]) {
    pintar(h`<div class="vazio-grande"><p><strong>Check-ins em dia!</strong></p>
      <p>Você já registrou as questões de hoje e de ontem. Para mudar alguma coisa, altere o registro do dia.</p>
      <div class="botoes">
        <a class="botao secundario" href="#/editar/${ocupado[E.hoje]}">Alterar o de hoje</a>
        <a class="botao secundario" href="#/editar/${ocupado[ontem]}">Alterar o de ontem</a>
      </div></div>`);
    return;
  }
  const escolhido = editando ? r.dia : (ocupado[E.hoje] ? ontem : E.hoje);
  $('#tela').innerHTML = paraHtml(h`
    <form data-form="registro" ${editando ? cru(`data-id="${id}"`) : ''} class="formulario" novalidate>
      <fieldset class="campo escolha-dia"><legend>Dia</legend>
        <div class="escolha-dia-opcoes">
          ${dias.map((d) => h`<label class="${ocupado[d.dia] ? 'ocupado' : ''}">
            <input type="radio" name="dia" value="${d.dia}" ${d.dia === escolhido ? cru('checked') : ''} ${ocupado[d.dia] ? cru('disabled') : ''}>
            <span><strong>${d.rotulo}</strong><small>${ocupado[d.dia] ? 'já registrado' : dataCurta(d.dia)}</small></span>
          </label>`)}
        </div>
        ${dias.filter((d) => ocupado[d.dia]).map((d) => h`<small class="nota">Um check-in por dia. Para mudar o de ${d.rotulo.toLowerCase()}, <a href="#/editar/${ocupado[d.dia]}">altere o registro</a>.</small>`)}
      </fieldset>
      <label class="foto-escolha">
        <input type="file" name="foto" accept="image/*" data-acao-mudar="previa-foto" class="so-leitor">
        <span class="foto-previa" id="previa">
          ${editando ? h`<img src="/api/registros/${id}/miniatura?v=${encodeURIComponent(r.atualizado_em)}" alt="">` : ''}
          <span class="foto-convite">${ICO.camera}<strong>${editando ? 'Trocar a foto' : 'Foto das questões'}</strong><small>${editando ? 'Sem foto nova, fica a atual.' : 'Obrigatória. Tire uma foto ou escolha da galeria para comprovar.'}</small></span>
        </span>
      </label>
      <label class="foto-escolha foto-escolha-2">
        <input type="file" name="foto2" accept="image/*" data-acao-mudar="previa-foto" class="so-leitor">
        <span class="foto-previa">
          ${editando && r.tem_foto2 ? h`<img src="/api/registros/${id}/foto2?v=${encodeURIComponent(r.atualizado_em)}" alt="">` : ''}
          <span class="foto-convite">${ICO.camera}<strong>${editando && r.tem_foto2 ? 'Trocar a 2ª foto' : 'Segunda foto'}</strong><small>Opcional. Por exemplo, o print das suas métricas na plataforma de questões.</small></span>
        </span>
      </label>
      ${editando && r.tem_foto2 ? h`<label class="marcar"><input type="checkbox" name="remover_foto2"> Tirar a segunda foto</label>` : ''}
      <div class="dupla">
        <label class="campo"><span>Questões feitas</span><input name="quantidade" type="number" inputmode="numeric" min="1" max="${E.maxQuestoes}" required value="${r.quantidade}"></label>
        <label class="campo"><span>Acertos <small>(opcional)</small></span><input name="acertos" type="number" inputmode="numeric" min="0" max="${E.maxQuestoes}" value="${r.acertos ?? ''}"></label>
      </div>
      <label class="campo"><span>Observação <small>(opcional)</small></span><textarea name="observacao" rows="2" maxlength="500" placeholder="Ex.: simulado da banca, revisão de crase">${r.observacao || ''}</textarea></label>
      <div class="botoes"><button type="submit" class="botao primario grande">${editando ? 'Salvar alteração' : 'Registrar'}</button></div>
    </form>`);
}

// ---------- Pessoa ----------
async function telaPessoa(par, id) {
  const eu = !id || id === E.eu.id;
  const pid = id || E.eu.id;
  moldura(eu ? 'eu' : 'pessoa', { titulo: eu ? 'Meu desempenho' : 'Desempenho', voltar: eu ? null : '#/ranking', conteudo: carregando });
  const p = await api('GET', `/api/pessoas/${pid}`);
  const geral = pct(p.acertos, p.base_acertos);
  pintar(h`
    ${eu ? '' : h`<div class="pessoa-topo">${avatar(p.pessoa, false, 'avatar-grande')}<h2 class="pessoa-nome">${p.pessoa.nome}</h2></div>`}
    <div class="sequencia ${p.sequencia ? '' : 'sequencia-zero'}">
      ${ICO.fogo}
      <p><strong>${plural(p.sequencia, 'dia seguido', 'dias seguidos')}</strong><br>
      <small>${p.sequencia ? (p.hoje ? 'Hoje já está garantido.' : 'Registre hoje para não perder a sequência.') : 'Registre questões hoje para começar uma sequência.'}</small></p>
    </div>
    <dl class="numeros">
      <div><dt>Hoje</dt><dd>${fmtNum(p.hoje)}</dd></div>
      <div><dt>7 dias</dt><dd>${fmtNum(p.semana)}</dd></div>
      <div><dt>30 dias</dt><dd>${fmtNum(p.mes)}</dd></div>
      <div><dt>Total</dt><dd>${fmtNum(p.total)}</dd></div>
    </dl>
    <dl class="dados">
      <div><dt>Dias estudados</dt><dd>${fmtNum(p.dias)}</dd></div>
      ${geral != null ? h`<div><dt>Acertos</dt><dd>${geral}% <small class="suave">(nos registros com acertos)</small></dd></div>` : ''}
      ${p.melhor_dia ? h`<div><dt>Melhor dia</dt><dd>${fmtNum(p.melhor_dia.questoes)} questões em ${dataBr(p.melhor_dia.dia)}</dd></div>` : ''}
    </dl>
    <h2 class="titulo-secao">Registros</h2>
    <ul class="feed" id="posts"></ul>
    ${botaoMais(`usuario=${pid}`, true)}`);
  const n = await carregarRegistros($('#posts'), `usuario=${pid}`, { semNome: true });
  if (!n) $('#posts').outerHTML = paraHtml(h`<p class="vazio">Nenhum registro ainda.${eu ? h` <a href="#/registrar">Registrar questões</a>` : ''}</p>`);
}

// ---------- Foto de perfil ----------
function telaPerfil() {
  const tem = !!E.eu.foto_v;
  moldura('perfil', {
    titulo: 'Foto de perfil', voltar: '#/mais',
    conteudo: h`
      <div class="perfil-previa">${avatar(E.eu, true, 'avatar-gigante')}</div>
      <p class="perfil-nome">${E.eu.nome}</p>
      <p class="nota perfil-nota">A foto aparece no ranking, no mural e nos seus grupos. Só quem está em algum grupo com você vê.</p>
      <div class="botoes botoes-coluna perfil-botoes">
        <label class="botao primario grande">
          <input type="file" accept="image/*" class="so-leitor" data-acao-mudar="foto-perfil">
          ${ICO.camera}<span>${tem ? 'Trocar a foto' : 'Escolher uma foto'}</span>
        </label>
        ${tem ? h`<button type="button" class="botao secundario perigo" data-acao="tirar-foto-perfil">Tirar a foto</button>` : ''}
      </div>`,
  });
}

// Recorta o meio da foto em quadrado e reduz (a foto de perfil é sempre redonda e pequena).
function recortarQuadrado(img, lado, qualidade) {
  const menor = Math.min(img.naturalWidth, img.naturalHeight);
  const final = Math.min(lado, menor);
  const c = document.createElement('canvas');
  c.width = final;
  c.height = final;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, final, final);
  ctx.drawImage(img, (img.naturalWidth - menor) / 2, (img.naturalHeight - menor) / 2, menor, menor, 0, 0, final, final);
  return new Promise((resolver, rejeitar) => c.toBlob((b) => (b ? resolver(b) : rejeitar(new Error('Não foi possível preparar a foto.'))), 'image/jpeg', qualidade));
}

// ---------- Mais ----------
async function telaMais() {
  const item = (href, titulo, texto) => h`<li><a class="menu-item" href="${href}"><span><strong>${titulo}</strong><br><span class="suave">${texto}</span></span>${ICO.seta}</a></li>`;
  moldura('mais', { titulo: 'Configurações', conteudo: carregando });
  await atualizarGrupos();
  const ativos = desafiosAtivos();
  pintar(h`
      <a class="perfil-cartao" href="#/perfil">
        ${avatar(E.eu, true, 'avatar-grande')}
        <span><strong>${E.eu.nome}</strong><small>${E.eu.foto_v ? 'Trocar a foto de perfil' : 'Adicionar uma foto de perfil'}</small></span>
        ${ICO.seta}
      </a>
      ${ativos.length ? h`
        <h2 class="titulo-secao titulo-primeiro">Meus desafios</h2>
        <ul class="menu">${ativos.map((d) => item(linkDesafio(d), d.nome, `${d.grupo_nome} · ${quandoDesafio(d)}`))}</ul>
        <h2 class="titulo-secao">Opções</h2>` : ''}
      <ul class="menu">
        ${item('#/grupos', 'Meus grupos', 'Criar, entrar com código e convidar amigos')}
        ${item('#/desafios', 'Desafios', 'As competições do grupo')}
        ${item('#/instalar', 'Instalar no celular', 'Deixar o app na tela inicial')}
        ${item('#/senha', 'Trocar minha senha', 'Escolher uma senha nova')}
      </ul>
      ${ehAdmin() ? h`
        <h2 class="titulo-secao">Administração</h2>
        <ul class="menu">
          ${item('#/usuarios', 'Contas', 'Todas as pessoas do app e senhas provisórias')}
        </ul>` : ''}
      <div class="botoes"><button type="button" class="botao secundario" data-acao="sair">Sair</button></div>`);
}

function telaSenha() {
  moldura('senha', {
    titulo: 'Trocar minha senha', voltar: '#/mais',
    conteudo: h`<form data-form="senha" class="formulario" novalidate>
      ${campoSenha('atual', 'Senha atual', 'current-password')}
      ${campoSenha('nova', 'Senha nova', 'new-password', `No mínimo ${E.senhaMin} caracteres.`)}
      ${campoSenha('nova2', 'Repita a senha nova', 'new-password')}
      <p class="nota">Ao trocar a senha, os outros aparelhos em que você entrou são desconectados.</p>
      <div class="botoes"><button type="submit" class="botao primario">Salvar senha</button></div>
    </form>`,
  });
}

const instalado = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let promptInstalacao = null;
window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); promptInstalacao = ev; });

function telaInstalar() {
  moldura('instalar', {
    titulo: 'Instalar no celular', voltar: '#/mais',
    conteudo: h`
      ${instalado() ? h`<p class="alerta alerta-ok">Você já está usando o app instalado.</p>` : ''}
      ${promptInstalacao ? h`<div class="botoes"><button type="button" class="botao primario grande" data-acao="instalar">Instalar agora</button></div>` : ''}
      <h2 class="titulo-secao">iPhone (Safari)</h2>
      <ol class="passos">
        <li>Abra este endereço no <strong>Safari</strong>.</li>
        <li>Toque no botão <strong>Compartilhar</strong> (o quadrado com a seta para cima).</li>
        <li>Escolha <strong>Adicionar à Tela de Início</strong> e confirme.</li>
      </ol>
      <h2 class="titulo-secao">Android (Chrome)</h2>
      <ol class="passos">
        <li>Abra este endereço no <strong>Chrome</strong>.</li>
        <li>Toque nos <strong>três pontinhos</strong>, no canto de cima.</li>
        <li>Escolha <strong>Instalar aplicativo</strong> (ou Adicionar à tela inicial).</li>
      </ol>`,
  });
}

// ---------- Desafios ----------
function formDesafio(d = {}) {
  const inicio = d.inicio || E.hoje;
  const fim = d.fim || somarDias(E.hoje, 29);
  return h`
    <label class="campo"><span>Nome do desafio</span><input name="nome" required maxlength="80" value="${d.nome || ''}" placeholder="Ex.: Reta final até a prova" autocomplete="off"></label>
    <div class="dupla">
      <label class="campo"><span>Começa em</span><input name="inicio" type="date" required value="${inicio}"></label>
      <label class="campo"><span>Termina em</span><input name="fim" type="date" required value="${fim}"></label>
    </div>
    <label class="campo"><span>Meta por pessoa <small>(opcional)</small></span><input name="meta" type="number" inputmode="numeric" min="1" value="${d.meta || ''}" placeholder="Ex.: 1000 questões"></label>`;
}

async function telaDesafios() {
  moldura('desafios', { titulo: 'Desafios', voltar: '#/mais', conteudo: carregando });
  await atualizarGrupos();
  const g = grupoAtual();
  if (!g) { pintar(semGrupo); return; }
  const lista = await api('GET', `/api/desafios?grupo=${g.id}`);
  telaDesafios.lista = lista;
  pintar(h`
    ${trocaGrupo()}
    ${lista.length ? h`<ul class="cartoes">
      ${lista.map((d) => h`<li class="cartao cartao-${d.situacao}">
        <div class="cartao-topo"><strong>${d.nome}</strong><span class="etiqueta">${SITUACAO_DESAFIO[d.situacao]}</span></div>
        <p class="suave">${dataBr(d.inicio)} a ${dataBr(d.fim)}${d.meta ? ` · meta de ${fmtNum(d.meta)} questões` : ''}</p>
        <div class="botoes">
          <a class="botao secundario" href="#/ranking?periodo=desafio&desafio=${d.id}">Ver ranking</a>
          ${ehDono(g) ? h`<button type="button" class="botao texto" data-acao="editar-desafio" data-id="${d.id}">Alterar</button>` : ''}
        </div>
      </li>`)}
    </ul>` : h`<p class="vazio">Nenhum desafio neste grupo ainda.${ehDono(g) ? '' : ' Quem é dono do grupo pode criar.'}</p>`}
    ${ehDono(g) ? h`
      <h2 class="titulo-secao">Novo desafio</h2>
      <form data-form="novo-desafio" class="formulario" novalidate>
        ${formDesafio()}
        <div class="botoes"><button type="submit" class="botao primario">Criar desafio</button></div>
      </form>` : ''}`);
}

// ---------- Grupos ----------
async function telaGrupos() {
  moldura('grupos', { titulo: 'Meus grupos', voltar: '#/mais', conteudo: carregando });
  await atualizarGrupos();
  const atual = grupoAtual();
  pintar(h`
    ${E.grupos.length ? h`<ul class="cartoes">
      ${E.grupos.map((g) => h`<li class="cartao ${atual && g.id === atual.id ? 'cartao-andamento' : ''}">
        <div class="cartao-topo"><strong>${g.nome}</strong><span class="etiqueta">${ehDono(g) ? 'Dono' : 'Membro'}</span></div>
        <p class="suave">${plural(g.membros, 'pessoa', 'pessoas')} · código <span class="codigo-curto">${g.codigo}</span></p>
        <div class="botoes">
          <a class="botao secundario" href="#/grupo/${g.id}">Abrir</a>
          <button type="button" class="botao texto" data-acao="convidar" data-codigo="${g.codigo}" data-nome="${g.nome}">Convidar</button>
        </div>
      </li>`)}
    </ul>` : h`<p class="vazio">Você ainda não está em nenhum grupo.</p>`}
    <h2 class="titulo-secao">Entrar com código</h2>
    <form data-form="entrar-grupo" class="formulario" novalidate>
      <label class="campo"><span>Código de convite</span><input name="codigo" required maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Ex.: K7M2QX" class="campo-codigo"></label>
      <div class="botoes"><button type="submit" class="botao primario">Entrar no grupo</button></div>
    </form>
    <h2 class="titulo-secao">Criar grupo</h2>
    <form data-form="novo-grupo" class="formulario" novalidate>
      <label class="campo"><span>Nome do grupo</span><input name="nome" required maxlength="60" autocomplete="off" placeholder="Ex.: Amigas da faculdade"></label>
      <label class="campo"><span>Meta mensal por pessoa</span><input name="meta" type="number" inputmode="numeric" min="1" value="1000"><small>Questões por mês. Dá para mudar depois; deixe em branco para não ter meta.</small></label>
      <p class="nota">Você vira dono do grupo: pode criar desafios e recebe um código para convidar os amigos. As suas questões contam em todos os grupos de que você participa.</p>
      <div class="botoes"><button type="submit" class="botao primario">Criar grupo</button></div>
    </form>`);
}

async function telaGrupo(par, id) {
  moldura('grupo', { titulo: 'Grupo', voltar: '#/grupos', conteudo: carregando });
  const g = await api('GET', `/api/grupos/${id}`);
  telaGrupo.dados = g;
  const dono = ehDono(g);
  $('#conteudo h1').innerHTML = paraHtml(tituloDoisTons(g.nome));
  document.title = `${g.nome} | Study Rats`;
  pintar(h`
    <section class="convite">
      <p class="convite-rotulo">Código de convite</p>
      <p class="codigo">${g.codigo}</p>
      <p class="convite-texto">Quem tiver o código cria a conta (ou entra na que já tem) e participa do grupo.</p>
      <div class="botoes"><button type="button" class="botao claro" data-acao="convidar" data-codigo="${g.codigo}" data-nome="${g.nome}">${ICO.compartilhar} Convidar amigos</button></div>
    </section>
    <div class="botoes">
      <button type="button" class="botao secundario" data-acao="escolher-grupo" data-id="${g.id}" data-ir="#/ranking">Ver ranking</button>
      <button type="button" class="botao secundario" data-acao="escolher-grupo" data-id="${g.id}" data-ir="#/desafios">Desafios</button>
    </div>
    <div class="meta-grupo">
      ${ICO.desafio}
      <p><strong>${g.meta_mensal ? `Meta de ${fmtNum(g.meta_mensal)} questões por mês` : 'Sem meta mensal'}</strong>
      <small>${g.meta_mensal ? 'Por pessoa, de 1º ao último dia do mês. Aparece na aba Mês do ranking.' : 'Quem é dono do grupo pode definir uma.'}</small></p>
      ${dono ? h`<button type="button" class="botao texto" data-acao="abrir-meta">Mudar</button>` : ''}
    </div>
    <h2 class="titulo-secao">Pessoas (${fmtNum(g.membros.length)})</h2>
    <ul class="membros">
      ${g.membros.map((m) => {
        const eu = m.id === E.eu.id;
        return h`<li class="membro">
          ${avatar(m, eu)}
          <a class="membro-nome" href="#/pessoa/${m.id}">${m.nome}${eu ? h` <small>você</small>` : ''}</a>
          ${m.papel === 'dono' ? h`<span class="etiqueta">Dono</span>` : ''}
          ${dono && !eu ? h`<button type="button" class="botao texto" data-acao="opcoes-membro" data-id="${m.id}">Opções</button>` : ''}
        </li>`;
      })}
    </ul>
    ${dono ? h`
      <h2 class="titulo-secao">Ajustes do grupo</h2>
      <div class="botoes">
        <button type="button" class="botao secundario" data-acao="abrir-renomear">Mudar o nome</button>
        <button type="button" class="botao secundario" data-acao="novo-codigo">Gerar código novo</button>
        <button type="button" class="botao secundario perigo" data-acao="excluir-grupo">Excluir grupo</button>
      </div>` : ''}
    <div class="botoes"><button type="button" class="botao texto" data-acao="sair-grupo">Sair do grupo</button></div>`);
}

// Quem já tem conta e abre um link de convite.
async function telaConvite(par, id, codigo) {
  moldura('convite', { titulo: 'Convite', conteudo: carregando });
  const c = await api('GET', `/api/convite/${encodeURIComponent(codigo)}`);
  const ja = E.grupos.find((g) => g.codigo === c.codigo);
  pintar(h`
    <section class="convite">
      <p class="convite-rotulo">Convite para o grupo</p>
      <p class="convite-nome">${c.nome}</p>
      <p class="convite-texto">${plural(c.membros, 'pessoa participa', 'pessoas participam')}. As suas questões passam a contar também no ranking deste grupo.</p>
      <div class="botoes">${ja
        ? h`<button type="button" class="botao claro" data-acao="escolher-grupo" data-id="${ja.id}" data-ir="#/ranking">Você já está nele: ver ranking</button>`
        : h`<button type="button" class="botao claro" data-acao="entrar-convite" data-codigo="${c.codigo}">Entrar no grupo</button>`}</div>
    </section>`);
}

// ---------- Participantes ----------
async function telaUsuarios() {
  if (!ehAdmin()) { location.hash = '#/mais'; return; }
  moldura('usuarios', { titulo: 'Contas', voltar: '#/mais', conteudo: carregando });
  const lista = await api('GET', '/api/usuarios');
  telaUsuarios.lista = lista;
  $('#tela').innerHTML = paraHtml(h`
    <ul class="cartoes">
      ${lista.map((u) => h`<li class="cartao ${u.ativo ? '' : 'inativo'}">
        <div class="cartao-topo"><strong>${u.nome}</strong><span class="etiqueta">${u.ativo ? E.perfis[u.perfil] : 'Desativado'}</span></div>
        <p class="suave">Usuário: ${u.usuario}${u.trocar_senha ? ' (ainda com senha provisória)' : ''}</p>
        <div class="botoes">
          <button type="button" class="botao secundario" data-acao="editar-usuario" data-id="${u.id}">Alterar</button>
          ${u.id !== E.eu.id ? h`<button type="button" class="botao secundario" data-acao="redefinir-senha" data-id="${u.id}">Nova senha</button>` : ''}
        </div>
      </li>`)}
    </ul>
    <h2 class="titulo-secao">Criar conta para alguém</h2>
    <p class="nota">Não é obrigatório: com o código de convite de um grupo, os amigos criam a própria conta.</p>
    <form data-form="novo-usuario" class="formulario" novalidate>
      <label class="campo"><span>Nome</span><input name="nome" required maxlength="80" autocomplete="off"></label>
      <label class="campo"><span>Nome de usuário</span><input name="usuario" required maxlength="30" autocapitalize="none" spellcheck="false" autocomplete="off"><small>Sem espaços nem acentos. É o que a pessoa digita para entrar.</small></label>
      <label class="campo"><span>Perfil</span><select name="perfil" required>
        <option value="participante">Participante: registra questões e vê o ranking</option>
        <option value="admin">Administrador: também cuida das contas e senhas</option>
      </select></label>
      <label class="campo"><span>Já entra em algum grupo?</span><select name="grupo">
        <option value="" selected>Nenhum (entra depois com o código do grupo)</option>
        ${E.grupos.map((g) => h`<option value="${g.id}">${g.nome}</option>`)}
      </select><small>Escolha um grupo só se a pessoa deve entrar nele agora.</small></label>
      ${campoSenha('senha', 'Senha provisória', 'new-password', `No mínimo ${E.senhaMin} caracteres. A pessoa é obrigada a trocar no primeiro acesso.`)}
      <div class="botoes"><button type="submit" class="botao primario">Cadastrar</button></div>
    </form>`);
}

// ---------- navegação ----------
const ROTAS = {
  ranking: telaRanking, mural: telaMural, registrar: telaFormRegistro, editar: telaFormRegistro, registro: telaRegistro,
  eu: telaPessoa, pessoa: telaPessoa, mais: telaMais, senha: telaSenha, instalar: telaInstalar,
  desafios: telaDesafios, usuarios: telaUsuarios, perfil: telaPerfil, grupos: telaGrupos, grupo: telaGrupo, convite: telaConvite,
};

let rotaAtual = '';
async function navegar() {
  if (!E.eu) return telaEntrar();
  if (E.eu.trocar_senha) return telaTrocarSenhaObrigatoria();
  const [caminho, consulta] = location.hash.replace(/^#\/?/, '').split('?');
  const [nome, id] = caminho.split('/');
  const tela = ROTAS[nome] || ROTAS.ranking;
  rotaAtual = ROTAS[nome] ? nome : 'ranking';
  $$('dialog').forEach((d) => d.close());
  await proteger(() => tela(new URLSearchParams(consulta || ''), id && /^\d+$/.test(id) ? Number(id) : undefined, id));
}
const recarregar = () => navegar();

async function iniciarSessao() {
  let d;
  try { d = await api('GET', '/api/eu'); } catch (e) {
    telaSolta(h`<h1>Sem conexão</h1>
      <p>Não foi possível falar com o app. Confira a internet do aparelho.</p>
      <button type="button" class="botao primario largo" data-acao="tentar-de-novo">Tentar de novo</button>`);
    throw e;
  }
  Object.assign(E, d);
  if (E.eu && !E.eu.trocar_senha) E.desafios = await api('GET', '/api/desafios').catch(() => []);
  await navegar();
}

// ---------- formulários ----------
function senhasIguais(form, a, b) {
  if (form[a].value !== form[b].value) throw new Error('As duas senhas não são iguais. Digite de novo.');
}
const lerDesafio = (form) => ({ nome: form.nome.value, inicio: form.inicio.value, fim: form.fim.value, meta: form.meta.value || null });

const FORMS = {
  async entrar(form) {
    await api('POST', '/api/entrar', { usuario: form.usuario.value, senha: form.senha.value });
    location.hash = form.dataset.convite ? `#/convite/${form.dataset.convite}` : '#/ranking';
    await iniciarSessao();
  },
  async 'primeiro-acesso'(form) {
    senhasIguais(form, 'senha', 'senha2');
    const r = await api('POST', '/api/primeiro-acesso', { nome: form.nome.value, usuario: form.usuario.value, senha: form.senha.value, grupo: form.grupo.value });
    if (r.grupo) escolherGrupo(r.grupo.id);
    location.hash = r.grupo ? `#/grupo/${r.grupo.id}` : '#/grupos';
    await iniciarSessao();
    aviso('Pronto! Agora convide os amigos com o código do grupo.');
  },
  async cadastro(form) {
    senhasIguais(form, 'senha', 'senha2');
    const r = await api('POST', '/api/cadastro', { codigo: form.codigo.value, nome: form.nome.value, usuario: form.usuario.value, senha: form.senha.value });
    if (r.grupo) escolherGrupo(r.grupo);
    location.hash = r.grupo ? '#/ranking' : '#/grupos';
    await iniciarSessao();
    aviso(r.grupo ? 'Conta criada. Bons estudos!' : 'Conta criada! Agora crie um grupo ou entre com o código de um amigo.');
  },
  async 'entrar-grupo'(form) {
    await entrarNoGrupo(form.codigo.value);
  },
  async 'novo-grupo'(form) {
    const g = await api('POST', '/api/grupos', { nome: form.nome.value, meta_mensal: form.meta.value === '' ? null : form.meta.value });
    escolherGrupo(g.id);
    await atualizarGrupos();
    aviso('Grupo criado! Agora convide os amigos com o código.');
    ir(`#/grupo/${g.id}`);
  },
  async 'meta-grupo'(form) {
    await api('PUT', `/api/grupos/${form.dataset.id}`, { meta_mensal: form.meta.value === '' ? null : form.meta.value });
    form.closest('dialog').close();
    aviso(form.meta.value ? 'Meta salva.' : 'Meta tirada.');
    await recarregar();
  },
  async 'renomear-grupo'(form) {
    await api('PUT', `/api/grupos/${form.dataset.id}`, { nome: form.nome.value });
    form.closest('dialog').close();
    aviso('Nome alterado.');
    await recarregar();
  },
  async senha(form) {
    senhasIguais(form, 'nova', 'nova2');
    await api('POST', '/api/senha', { atual: form.atual.value, nova: form.nova.value });
    aviso('Senha salva.');
    if (form.dataset.obrigatoria) await iniciarSessao(); else ir('#/mais');
  },
  async registro(form) {
    const id = form.dataset.id;
    const qtd = Number(form.quantidade.value);
    if (!Number.isInteger(qtd) || qtd < 1) throw new Error('Informe quantas questões você fez.');
    if (form.acertos.value !== '' && Number(form.acertos.value) > qtd) throw new Error('Os acertos não podem passar da quantidade de questões.');
    if (!form.dia.value) throw new Error('Informe o dia.');
    const arquivo = form.foto.files[0];
    if (!id && !arquivo) throw new Error('Anexe uma foto das questões para comprovar.');
    const fd = new FormData();
    fd.append('quantidade', String(qtd));
    fd.append('acertos', form.acertos.value);
    fd.append('dia', form.dia.value);
    fd.append('observacao', form.observacao.value);
    const arquivo2 = form.foto2.files[0];
    if (form.remover_foto2 && form.remover_foto2.checked && !arquivo2) fd.append('remover_foto2', '1');
    const botao = form.querySelector('[type="submit"]');
    const rotulo = botao.textContent;
    try {
      if (arquivo || arquivo2) botao.textContent = 'Preparando as fotos…';
      if (arquivo) {
        const img = await carregarImagem(arquivo);
        fd.append('foto', await reduzir(img, 1600, 0.82), 'foto.jpg');
        fd.append('miniatura', await reduzir(img, 600, 0.75), 'miniatura.jpg');
      }
      // A segunda foto costuma ser um print com letras pequenas: fica um pouco maior e mais nítida.
      if (arquivo2) fd.append('foto2', await reduzir(await carregarImagem(arquivo2), 2000, 0.85), 'foto2.jpg');
      if (arquivo || arquivo2) botao.textContent = 'Enviando…';
      await salvarRegistro(id, fd);
    } finally { botao.textContent = rotulo; }
  },
  async 'novo-usuario'(form) {
    await api('POST', '/api/usuarios', { nome: form.nome.value, usuario: form.usuario.value, perfil: form.perfil.value, senha: form.senha.value, grupo_id: form.grupo.value || null });
    aviso(`Pronto. Passe para a pessoa o usuário "${form.usuario.value.trim().toLowerCase()}" e a senha provisória.`);
    await recarregar();
  },
  async 'editar-usuario'(form) {
    const u = telaUsuarios.lista.find((x) => x.id === Number(form.dataset.id));
    await api('PUT', `/api/usuarios/${u.id}`, { nome: form.nome.value, perfil: form.perfil.value || u.perfil, ativo: form.ativo.checked });
    form.closest('dialog').close();
    aviso('Alterado.');
    await recarregar();
  },
  async 'redefinir-senha'(form) {
    await api('POST', `/api/usuarios/${form.dataset.id}/senha`, { senha: form.senha.value });
    form.closest('dialog').close();
    aviso('Senha provisória definida. Passe para a pessoa.');
    await recarregar();
  },
  async 'novo-desafio'(form) {
    await api('POST', '/api/desafios', { ...lerDesafio(form), grupo_id: grupoAtual().id });
    aviso('Desafio criado.');
    await recarregar();
  },
  async 'editar-desafio'(form) {
    await api('PUT', `/api/desafios/${form.dataset.id}`, lerDesafio(form));
    form.closest('dialog').close();
    aviso('Desafio alterado.');
    await recarregar();
  },
};

async function entrarNoGrupo(codigo) {
  const r = await api('POST', '/api/grupos/entrar', { codigo });
  escolherGrupo(r.id);
  await atualizarGrupos();
  aviso(r.ja ? `Você já estava no grupo "${r.nome}".` : `Você entrou no grupo "${r.nome}".`);
  ir('#/ranking');
}

// Manda o convite pelo jeito do celular (WhatsApp etc.); no computador, copia o texto.
async function convidar(codigo, nome) {
  const link = linkConvite(codigo);
  const texto = `Entra no meu grupo "${nome}" no Study Rats pra gente comparar as questões! Código: ${codigo}`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Study Rats', text: texto, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(`${texto}\n${link}`);
    aviso('Convite copiado. Cole no WhatsApp ou onde quiser.');
  } catch {
    abrirJanela(h`<h2>Convite</h2><p>Copie e mande para os amigos:</p>
      <label class="campo"><span class="so-leitor">Link do convite</span><input readonly value="${link}"></label>
      <p class="nota">Ou passe o código <strong class="codigo-curto">${codigo}</strong>.</p>
      <div class="botoes botoes-coluna"><button type="button" class="botao texto" data-acao="fechar-janela">Fechar</button></div>`);
  }
}

async function salvarRegistro(id, fd) {
  if (id) {
    await api('PUT', `/api/registros/${id}`, fd);
    aviso('Registro alterado.');
    ir(`#/registro/${id}`);
  } else {
    await api('POST', '/api/registros', fd);
    aviso('Questões registradas! Bom trabalho.');
    sessionStorage.setItem('periodo', sessionStorage.getItem('periodo') || '7');
    ir('#/ranking');
  }
}

// ---------- ações ----------
const ACOES = {
  'ver-senha'(el) {
    const input = el.parentElement.querySelector('input');
    const mostrar = input.type === 'password';
    input.type = mostrar ? 'text' : 'password';
    el.textContent = mostrar ? 'Esconder' : 'Mostrar';
  },
  async sair() {
    await api('POST', '/api/sair', {});
    E.eu = null;
    location.hash = '#/';
    await iniciarSessao();
  },
  async 'tentar-de-novo'() { await iniciarSessao(); },
  async 'tirar-foto-perfil'() {
    const ok = await perguntar({ titulo: 'Tirar a foto de perfil?', texto: 'No lugar dela, aparecem as iniciais do seu nome.', botoes: [{ rotulo: 'Tirar a foto', valor: 'sim', estilo: 'primario perigo-cheio' }] });
    if (!ok) return;
    await api('DELETE', '/api/eu/foto');
    E.eu.foto_v = null;
    aviso('Foto tirada.');
    telaPerfil();
  },
  'escolher-grupo'(el) {
    escolherGrupo(Number(el.dataset.id));
    if (el.dataset.ir) ir(el.dataset.ir); else recarregar();
  },
  async convidar(el) { await convidar(el.dataset.codigo, el.dataset.nome); },
  async 'entrar-convite'(el) { await entrarNoGrupo(el.dataset.codigo); },
  'abrir-renomear'() {
    const g = telaGrupo.dados;
    abrirJanela(h`<h2>Nome do grupo</h2>
      <form data-form="renomear-grupo" data-id="${g.id}" novalidate>
        <label class="campo"><span>Nome</span><input name="nome" required maxlength="60" value="${g.nome}" autocomplete="off"></label>
        <div class="botoes botoes-coluna"><button type="submit" class="botao primario">Salvar</button><button type="button" class="botao texto" data-acao="fechar-janela">Cancelar</button></div>
      </form>`);
  },
  'abrir-meta'() {
    const g = telaGrupo.dados;
    abrirJanela(h`<h2>Meta mensal</h2>
      <p>Quantas questões cada pessoa deve fazer por mês. Conta de 1º ao último dia do mês.</p>
      <form data-form="meta-grupo" data-id="${g.id}" novalidate>
        <label class="campo"><span>Questões por mês</span><input name="meta" type="number" inputmode="numeric" min="1" value="${g.meta_mensal || ''}" placeholder="Sem meta"></label>
        <div class="botoes botoes-coluna"><button type="submit" class="botao primario">Salvar</button><button type="button" class="botao texto" data-acao="fechar-janela">Cancelar</button></div>
      </form>`);
  },
  async 'novo-codigo'() {
    const g = telaGrupo.dados;
    const ok = await perguntar({
      titulo: 'Gerar um código novo?',
      texto: `O código ${g.codigo} para de funcionar. Quem já está no grupo continua nele.`,
      botoes: [{ rotulo: 'Gerar código novo', valor: 'sim', estilo: 'primario' }],
    });
    if (!ok) return;
    await api('POST', `/api/grupos/${g.id}/codigo`, {});
    aviso('Código novo gerado.');
    await recarregar();
  },
  async 'excluir-grupo'() {
    const g = telaGrupo.dados;
    const ok = await perguntar({
      titulo: `Excluir o grupo "${g.nome}"?`,
      texto: 'O grupo e os desafios dele deixam de existir para todo mundo. As questões registradas continuam valendo nos outros grupos. Não dá para desfazer.',
      botoes: [{ rotulo: 'Excluir grupo', valor: 'sim', estilo: 'primario perigo-cheio' }],
    });
    if (!ok) return;
    await api('DELETE', `/api/grupos/${g.id}`);
    await atualizarGrupos();
    aviso('Grupo excluído.');
    ir('#/grupos');
  },
  async 'sair-grupo'() {
    const g = telaGrupo.dados;
    const sozinho = g.membros.length <= 1;
    const ok = await perguntar({
      titulo: `Sair do grupo "${g.nome}"?`,
      texto: sozinho ? 'Você é a única pessoa do grupo: ao sair, ele é excluído.'
        : 'Você sai do ranking deste grupo. Para voltar, vai precisar do código de convite.',
      botoes: [{ rotulo: 'Sair do grupo', valor: 'sim', estilo: 'primario perigo-cheio' }],
    });
    if (!ok) return;
    await api('DELETE', `/api/grupos/${g.id}/membros/${E.eu.id}`);
    await atualizarGrupos();
    aviso('Você saiu do grupo.');
    ir('#/grupos');
  },
  async 'opcoes-membro'(el) {
    const g = telaGrupo.dados;
    const m = g.membros.find((x) => x.id === Number(el.dataset.id));
    const escolha = await perguntar({
      titulo: m.nome,
      botoes: [
        { rotulo: m.papel === 'dono' ? 'Deixar de ser dono' : 'Tornar dono do grupo', valor: 'papel' },
        { rotulo: 'Tirar do grupo', valor: 'tirar', estilo: 'secundario perigo' },
      ],
    });
    if (escolha === 'papel') {
      await api('PUT', `/api/grupos/${g.id}/membros/${m.id}`, { papel: m.papel === 'dono' ? 'membro' : 'dono' });
      aviso('Alterado.');
    } else if (escolha === 'tirar') {
      await api('DELETE', `/api/grupos/${g.id}/membros/${m.id}`);
      aviso(`${primeiroNome(m.nome)} saiu do grupo.`);
    } else return;
    await recarregar();
  },
  'fechar-janela'(el) { el.closest('dialog').close(); },
  async curtir(el) {
    const curtido = el.getAttribute('aria-pressed') === 'true';
    const r = await api(curtido ? 'DELETE' : 'POST', `/api/registros/${el.dataset.id}/curtir`, curtido ? undefined : {});
    $$(`[data-acao="curtir"][data-id="${el.dataset.id}"]`).forEach((b) => {
      b.setAttribute('aria-pressed', r.eu_curti ? 'true' : 'false');
      b.querySelector('.curtir-n').textContent = r.curtidas || '';
    });
  },
  async 'mais-registros'(el) {
    const consulta = [el.dataset.consulta, `antes=${el.dataset.antes}`].filter(Boolean).join('&');
    await carregarRegistros($('#posts'), consulta, { semNome: !!el.dataset.semNome });
  },
  async 'excluir-registro'(el) {
    const ok = await perguntar({
      titulo: 'Excluir este registro?',
      texto: 'As questões saem do ranking e a foto é apagada. Não dá para desfazer.',
      botoes: [{ rotulo: 'Excluir', valor: 'sim', estilo: 'primario perigo-cheio' }],
    });
    if (!ok) return;
    await api('DELETE', `/api/registros/${el.dataset.id}`);
    aviso('Registro excluído.');
    ir('#/mural');
  },
  'editar-desafio'(el) {
    const d = telaDesafios.lista.find((x) => x.id === Number(el.dataset.id));
    abrirJanela(h`<h2>Alterar desafio</h2>
      <form data-form="editar-desafio" data-id="${d.id}" novalidate>
        ${formDesafio(d)}
        <div class="botoes botoes-coluna">
          <button type="submit" class="botao primario">Salvar</button>
          <button type="button" class="botao secundario perigo" data-acao="excluir-desafio" data-id="${d.id}">Excluir desafio</button>
          <button type="button" class="botao texto" data-acao="fechar-janela">Cancelar</button>
        </div>
      </form>`);
  },
  async 'excluir-desafio'(el) {
    el.closest('dialog').close();
    const ok = await perguntar({
      titulo: 'Excluir o desafio?',
      texto: 'Os registros de questões continuam; só o desafio (e o ranking dele) deixa de existir.',
      botoes: [{ rotulo: 'Excluir', valor: 'sim', estilo: 'primario perigo-cheio' }],
    });
    if (!ok) return;
    await api('DELETE', `/api/desafios/${el.dataset.id}`);
    aviso('Desafio excluído.');
    await recarregar();
  },
  'editar-usuario'(el) {
    const u = telaUsuarios.lista.find((x) => x.id === Number(el.dataset.id));
    const eu = u.id === E.eu.id;
    abrirJanela(h`<h2>Alterar ${u.nome}</h2>
      <form data-form="editar-usuario" data-id="${u.id}" novalidate>
        <label class="campo"><span>Nome</span><input name="nome" required maxlength="80" value="${u.nome}" autocomplete="off"></label>
        <label class="campo"><span>Perfil</span><select name="perfil" ${eu ? cru('disabled') : ''}>
          ${Object.entries(E.perfis).map(([v, r]) => h`<option value="${v}" ${v === u.perfil ? cru('selected') : ''}>${r}</option>`)}
        </select></label>
        <label class="marcar"><input type="checkbox" name="ativo" ${u.ativo ? cru('checked') : ''} ${eu ? cru('disabled') : ''}> Pode entrar e aparece no ranking</label>
        ${eu ? h`<p class="nota">Você não pode mudar o perfil nem desativar o seu próprio usuário.</p>` : ''}
        <div class="botoes botoes-coluna"><button type="submit" class="botao primario">Salvar</button><button type="button" class="botao texto" data-acao="fechar-janela">Cancelar</button></div>
      </form>`);
  },
  'redefinir-senha'(el) {
    const u = telaUsuarios.lista.find((x) => x.id === Number(el.dataset.id));
    abrirJanela(h`<h2>Nova senha para ${u.nome}</h2>
      <p>Defina uma senha provisória e passe para a pessoa. Ela é desconectada e, ao entrar, cria a própria senha.</p>
      <form data-form="redefinir-senha" data-id="${u.id}" novalidate>
        ${campoSenha('senha', 'Senha provisória', 'new-password', `No mínimo ${E.senhaMin} caracteres.`)}
        <div class="botoes botoes-coluna"><button type="submit" class="botao primario">Definir senha</button><button type="button" class="botao texto" data-acao="fechar-janela">Cancelar</button></div>
      </form>`);
  },
  async instalar() {
    if (!promptInstalacao) return;
    promptInstalacao.prompt();
    await promptInstalacao.userChoice;
    promptInstalacao = null;
    telaInstalar();
  },
};

// Ações disparadas quando um campo muda (select de desafio, escolha de foto).
const MUDANCAS = {
  async 'foto-perfil'(el) {
    const arquivo = el.files[0];
    if (!arquivo) return;
    const rotulo = el.parentElement.querySelector('span');
    rotulo.textContent = 'Enviando…';
    try {
      const img = await carregarImagem(arquivo);
      const fd = new FormData();
      fd.append('foto', await recortarQuadrado(img, 512, 0.85), 'perfil.jpg');
      const r = await api('PUT', '/api/eu/foto', fd);
      E.eu.foto_v = r.foto_v;
      aviso('Foto de perfil salva.');
    } finally { el.value = ''; }
    telaPerfil();
  },
  'escolher-desafio'(el) { location.hash = `#/ranking?periodo=desafio&desafio=${el.value}`; },
  async 'previa-foto'(el) {
    const arquivo = el.files[0];
    const previa = el.closest('.foto-escolha').querySelector('.foto-previa');
    previa.querySelectorAll('img').forEach((i) => i.remove());
    if (!arquivo) return;
    const url = URL.createObjectURL(arquivo);
    const img = document.createElement('img');
    img.alt = 'Prévia da foto escolhida';
    img.src = url;
    img.onload = () => URL.revokeObjectURL(url);
    img.onerror = () => { URL.revokeObjectURL(url); img.remove(); };
    previa.prepend(img);
    const t = previa.querySelector('.foto-convite strong');
    if (t) t.textContent = el.name === 'foto2' ? 'Trocar a 2ª foto' : 'Trocar a foto';
  },
};

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-acao]');
  if (!el || !ACOES[el.dataset.acao]) return;
  ev.preventDefault();
  proteger(() => ACOES[el.dataset.acao](el), el.tagName === 'BUTTON' ? el : null);
});
document.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-acao-mudar]');
  if (el && MUDANCAS[el.dataset.acaoMudar]) proteger(() => MUDANCAS[el.dataset.acaoMudar](el));
});
document.addEventListener('submit', (ev) => {
  const form = ev.target.closest('form[data-form]');
  if (!form || !FORMS[form.dataset.form]) return;
  ev.preventDefault();
  proteger(() => FORMS[form.dataset.form](form), form.querySelector('[type="submit"]'));
});
window.addEventListener('hashchange', navegar);
// Ao voltar para o app depois de um tempo, atualiza o ranking (a data pode ter virado e os amigos registrado).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && E.eu && ['ranking', 'mural'].includes(rotaAtual) && !$('dialog')) {
    api('GET', '/api/eu').then((d) => { Object.assign(E, d); navegar(); }).catch(() => {});
  }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

proteger(iniciarSessao);
