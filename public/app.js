/* App Letícia — interface. Sem bibliotecas externas. */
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
const avatar = (nome, eu, extra = '') => h`<span class="avatar ${eu ? 'avatar-eu' : ''} ${extra}" aria-hidden="true">${iniciais(nome)}</span>`;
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
  camera: svg('<path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/>'),
};

// ---------- estado e API ----------
const E = { eu: null, hoje: null, perfis: {}, senhaMin: 8, diasParaTras: 60, maxQuestoes: 2000, configurado: true };
const ehAdmin = () => E.eu && E.eu.perfil === 'admin';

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
    if (dados.codigo === 'login') { E.eu = null; telaEntrar(); e.silencioso = true; }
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
  { rota: 'mais', rotulo: 'Mais', ico: ICO.mais },
];
const GRUPO_DA_ROTA = { registro: 'mural', editar: 'mural', usuarios: 'mais', desafios: 'mais', senha: 'mais', instalar: 'mais' };

function moldura(rota, { titulo, voltar, conteudo }) {
  const ativa = GRUPO_DA_ROTA[rota] || rota;
  $('#app').innerHTML = paraHtml(h`
    <a class="pular" href="#conteudo">Ir para o conteúdo</a>
    <nav class="nav" aria-label="Principal">
      <div class="marca"><span class="marca-selo" aria-hidden="true"></span>App Letícia</div>
      ${NAV.map((n) => h`
        <a href="#/${n.rota}" class="nav-item ${n.destaque ? 'nav-destaque' : ''}" ${n.rota === ativa ? cru('aria-current="page"') : ''}>
          ${n.ico}<span class="curto">${n.rotulo}</span><span class="longo">${n.rotuloLongo || n.rotulo}</span>
        </a>`)}
      <div class="nav-quem">${E.eu.nome}<br><small>${E.perfis[E.eu.perfil]}</small></div>
    </nav>
    <main id="conteudo" tabindex="-1">
      <header class="topo">
        ${voltar ? h`<a class="voltar" href="${voltar}" aria-label="Voltar">${ICO.voltar}</a>` : ''}
        <h1>${tituloDoisTons(titulo)}</h1>
      </header>
      <div id="tela">${conteudo}</div>
    </main>`);
  document.title = `${titulo} | App Letícia`;
  window.scrollTo(0, 0);
}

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
    <div class="marca marca-grande"><span class="marca-selo" aria-hidden="true"></span>App Letícia</div>
    ${conteudo}</div></main>`);
  const primeiro = $('#app input');
  if (primeiro) primeiro.focus();
}

function telaEntrar() {
  document.title = 'Entrar | App Letícia';
  if (!E.configurado) {
    telaSolta(h`
      <h1>Primeiro acesso</h1>
      <p>Crie o usuário da administradora. Depois, é ela quem cadastra os amigos.</p>
      <form data-form="primeiro-acesso" novalidate>
        <label class="campo"><span>Seu nome</span><input name="nome" required maxlength="80" autocomplete="name"></label>
        <label class="campo"><span>Nome de usuário</span><input name="usuario" required maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false"><small>Sem espaços nem acentos. Exemplo: leticia</small></label>
        ${campoSenha('senha', 'Senha', 'new-password', `No mínimo ${E.senhaMin} caracteres.`)}
        ${campoSenha('senha2', 'Repita a senha', 'new-password')}
        <button type="submit" class="botao primario largo">Criar administradora</button>
      </form>`);
    return;
  }
  telaSolta(h`
    <h1>Entrar</h1>
    <form data-form="entrar" novalidate>
      <label class="campo"><span>Usuário</span><input name="usuario" required autocomplete="username" autocapitalize="none" spellcheck="false"></label>
      ${campoSenha('senha', 'Senha', 'current-password')}
      <button type="submit" class="botao primario largo">Entrar</button>
    </form>
    <p class="nota">Esqueceu a senha? Peça à administradora para criar uma nova.</p>`);
}

function telaTrocarSenhaObrigatoria() {
  document.title = 'Criar senha | App Letícia';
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
  { id: '30', rotulo: '30 dias' },
  { id: 'desafio', rotulo: 'Desafio' },
];
const SITUACAO_DESAFIO = { andamento: 'Em andamento', futuro: 'Ainda vai começar', encerrado: 'Encerrado' };

function textoPeriodo(r) {
  if (r.periodo === '7') return `Últimos 7 dias, de ${dataCurta(r.de)} até hoje`;
  if (r.periodo === '30') return `Últimos 30 dias, de ${dataCurta(r.de)} até hoje`;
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
      ${avatar(l.nome, eu)}
      <span class="rank-meio">
        <span class="rank-nome">${l.nome}${eu ? h` <small>você</small>` : ''}</span>
        <span class="barra" aria-hidden="true"><span data-largura="${largura}"></span></span>
        <span class="rank-detalhe">${detalhes}${meta ? ` · ${Math.min(100, Math.round((l.questoes * 100) / meta))}% da meta` : ''}</span>
      </span>
      <span class="rank-num"><strong>${fmtNum(l.questoes)}</strong><small>questões</small></span>
    </a></li>`;
}

async function telaRanking(par) {
  const periodo = PERIODOS.some((p) => p.id === par.get('periodo')) ? par.get('periodo') : (sessionStorage.getItem('periodo') || '7');
  sessionStorage.setItem('periodo', periodo);
  moldura('ranking', { titulo: 'Ranking', conteudo: carregando });
  let desafios = [];
  let desafioId = null;
  if (periodo === 'desafio') {
    desafios = await api('GET', '/api/desafios');
    desafioId = Number(par.get('desafio')) || (desafios[0] && desafios[0].id) || null;
  }
  const seletor = h`
    <div class="segmentos" role="group" aria-label="Período do ranking">
      ${PERIODOS.map((p) => h`<a href="#/ranking?periodo=${p.id}" class="segmento" ${p.id === periodo ? cru('aria-current="true"') : ''}>${p.rotulo}</a>`)}
    </div>`;

  if (periodo === 'desafio' && !desafioId) {
    $('#tela').innerHTML = paraHtml(h`${seletor}
      <div class="vazio-grande">
        <p><strong>Nenhum desafio criado ainda.</strong></p>
        <p>Um desafio é uma competição com data de início e fim (por exemplo, "Reta final até a prova").</p>
        ${ehAdmin() ? h`<div class="botoes"><a class="botao primario" href="#/desafios">Criar desafio</a></div>` : h`<p class="suave">Peça à administradora para criar um.</p>`}
      </div>`);
    return;
  }

  const q = periodo === 'desafio' ? `periodo=desafio&desafio=${desafioId}` : `periodo=${periodo}`;
  const r = await api('GET', `/api/ranking?${q}`);
  const minha = r.linhas.find((l) => l.usuario_id === E.eu.id);
  const lider = r.linhas[0] ? r.linhas[0].questoes : 0;
  const meta = r.desafio && r.desafio.meta;
  let frase = '';
  if (minha) {
    if (!minha.questoes) frase = 'Registre questões para entrar no ranking.';
    else if (minha.posicao === 1) frase = r.linhas.length > 1 ? 'Você está na liderança. Continue assim!' : 'Você está na frente. Chame os amigos!';
    else {
      const acima = r.linhas.filter((l) => l.questoes > minha.questoes).pop();
      if (acima) frase = `Faltam ${plural(acima.questoes - minha.questoes + 1, 'questão', 'questões')} para passar ${primeiroNome(acima.nome)}.`;
    }
  }
  const rotulo = r.desafio ? `Suas questões em ${r.desafio.nome}` : `Suas questões nos últimos ${r.periodo} dias`;
  pintar(h`
    <section class="destaque">
      <div class="destaque-topo">
        ${avatar(E.eu.nome, true, 'avatar-claro')}
        <p class="destaque-ola"><small>${saudacao()},</small><strong>${primeiroNome(E.eu.nome)}</strong></p>
        ${minha && minha.questoes ? h`<span class="chip-claro">${minha.posicao}º lugar</span>` : ''}
      </div>
      <p class="destaque-rotulo">${rotulo}</p>
      <p class="destaque-num">${fmtNum(minha ? minha.questoes : 0)}</p>
      ${frase ? h`<p class="destaque-sub">${frase}</p>` : ''}
      <nav class="destaque-acoes" aria-label="Atalhos">
        <a href="#/registrar">${ICO.nova}<span>Registrar</span></a>
        <a href="#/mural">${ICO.mural}<span>Mural</span></a>
        <a href="#/desafios">${ICO.desafio}<span>Desafios</span></a>
        <a href="#/eu">${ICO.grafico}<span>Desempenho</span></a>
      </nav>
    </section>
    ${seletor}
    ${periodo === 'desafio' && desafios.length > 1 ? h`
      <label class="campo campo-desafio"><span class="so-leitor">Desafio</span>
        <select data-acao-mudar="escolher-desafio">
          ${desafios.map((d) => h`<option value="${d.id}" ${d.id === desafioId ? cru('selected') : ''}>${d.nome} (${SITUACAO_DESAFIO[d.situacao].toLowerCase()})</option>`)}
        </select>
      </label>` : ''}
    <div class="secao-topo"><h2>Classificação</h2><span>${fmtNum(r.total)} questões no grupo</span></div>
    <p class="periodo">${textoPeriodo(r)}${meta ? ` · meta de ${fmtNum(meta)} por pessoa` : ''}</p>
    <ol class="ranking">${r.linhas.map((l) => linhaRanking(l, lider, meta))}</ol>
    ${r.linhas.length < 2 ? h`<p class="nota">O ranking fica mais divertido com os amigos.${ehAdmin() ? h` <a href="#/usuarios">Cadastre-os em Mais, Participantes.</a>` : ''}</p>` : ''}`);
}

// ---------- Mural ----------
function cartaoRegistro(r, { semNome } = {}) {
  const p = pct(r.acertos, r.acertos == null ? 0 : r.quantidade);
  return h`
    <li class="post" data-registro="${r.id}">
      ${semNome ? '' : h`<header class="post-topo">${avatar(r.nome, r.usuario_id === E.eu.id)}<a href="#/pessoa/${r.usuario_id}" class="post-nome">${r.nome}</a><span class="suave">${diaRelativo(r.dia)}</span></header>`}
      <a class="post-foto" href="#/registro/${r.id}">
        <img src="/api/registros/${r.id}/miniatura?v=${encodeURIComponent(r.atualizado_em)}" alt="Foto de comprovação de ${r.nome}" loading="lazy" decoding="async">
      </a>
      <div class="post-corpo">
        <p class="post-num"><strong>${fmtNum(r.quantidade)}</strong> ${r.quantidade === 1 ? 'questão' : 'questões'}${semNome ? h` <span class="suave">· ${diaRelativo(r.dia)}</span>` : ''}</p>
        ${r.materia || p != null ? h`<p class="post-detalhe">${[r.materia, p != null ? `${r.acertos} acertos (${p}%)` : null].filter(Boolean).join(' · ')}</p>` : ''}
        ${r.observacao ? h`<p class="post-obs quebra">${r.observacao}</p>` : ''}
        ${botaoCurtir(r)}
      </div>
    </li>`;
}

function botaoCurtir(r) {
  return h`<button type="button" class="curtir" data-acao="curtir" data-id="${r.id}" aria-pressed="${r.eu_curti ? 'true' : 'false'}" aria-label="Curtir">
    ${ICO.coracao}<span class="curtir-n">${r.curtidas || ''}</span></button>`;
}

async function carregarRegistros(lista, consulta, opcoes) {
  const r = await api('GET', `/api/registros?${consulta}`);
  lista.insertAdjacentHTML('beforeend', paraHtml(r.registros.map((x) => cartaoRegistro(x, opcoes))));
  const botao = lista.parentElement.querySelector('[data-acao="mais-registros"]');
  if (botao) {
    botao.hidden = !r.mais;
    const ultimo = r.registros[r.registros.length - 1];
    if (ultimo) botao.dataset.antes = ultimo.id;
  }
  return r.registros.length;
}

async function telaMural() {
  moldura('mural', {
    titulo: 'Mural',
    conteudo: h`
      <ul class="posts" id="posts"></ul>
      <div class="botoes"><button type="button" class="botao secundario" data-acao="mais-registros" data-consulta="" hidden>Ver mais</button></div>`,
  });
  const n = await carregarRegistros($('#posts'), '', {});
  if (!n) {
    $('#posts').outerHTML = paraHtml(h`<div class="vazio-grande"><p><strong>Ninguém registrou questões ainda.</strong></p>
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
      <header class="post-topo">${avatar(r.nome, meu)}<a href="#/pessoa/${r.usuario_id}" class="post-nome">${r.nome}</a><span class="suave">${diaDaSemana(r.dia)}, ${dataBr(r.dia)}</span></header>
      <a href="/api/registros/${r.id}/foto?v=${encodeURIComponent(r.atualizado_em)}" target="_blank" rel="noopener" class="ficha-foto">
        <img src="/api/registros/${r.id}/foto?v=${encodeURIComponent(r.atualizado_em)}" alt="Foto de comprovação de ${r.nome}">
      </a>
      <div class="post-corpo">
        <p class="ficha-num"><strong>${fmtNum(r.quantidade)}</strong> ${r.quantidade === 1 ? 'questão' : 'questões'}</p>
        <dl class="dados">
          ${r.materia ? h`<div><dt>Matéria</dt><dd>${r.materia}</dd></div>` : ''}
          ${p != null ? h`<div><dt>Acertos</dt><dd>${r.acertos} de ${r.quantidade} (${p}%)</dd></div>` : ''}
          ${r.observacao ? h`<div><dt>Observação</dt><dd class="quebra">${r.observacao}</dd></div>` : ''}
        </dl>
        ${botaoCurtir(r)}
        ${r.quem_curtiu.length ? h`<p class="nota">Curtido por ${r.quem_curtiu.join(', ')}.</p>` : ''}
      </div>
    </article>
    ${meu || ehAdmin() ? h`<div class="botoes">
      ${meu ? h`<a class="botao secundario" href="#/editar/${r.id}">Alterar</a>` : ''}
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

const materiasUsadas = () => { try { return JSON.parse(localStorage.getItem('materias') || '[]'); } catch { return []; } };
function guardarMateria(m) {
  if (!m) return;
  const l = [m, ...materiasUsadas().filter((x) => x.toLowerCase() !== m.toLowerCase())].slice(0, 20);
  localStorage.setItem('materias', JSON.stringify(l));
}

async function telaFormRegistro(par, id) {
  const editando = !!id;
  moldura(editando ? 'editar' : 'registrar', { titulo: editando ? 'Alterar registro' : 'Registrar questões', voltar: editando ? `#/registro/${id}` : null, conteudo: carregando });
  let r = { dia: E.hoje, quantidade: '', acertos: '', materia: '', observacao: '' };
  if (editando) {
    r = await api('GET', `/api/registros/${id}`);
    if (r.usuario_id !== E.eu.id) { ir(`#/registro/${id}`); return; }
  }
  $('#tela').innerHTML = paraHtml(h`
    <form data-form="registro" ${editando ? cru(`data-id="${id}"`) : ''} class="formulario" novalidate>
      <label class="foto-escolha">
        <input type="file" name="foto" accept="image/*" data-acao-mudar="previa-foto" class="so-leitor">
        <span class="foto-previa" id="previa">
          ${editando ? h`<img src="/api/registros/${id}/miniatura?v=${encodeURIComponent(r.atualizado_em)}" alt="">` : ''}
          <span class="foto-convite">${ICO.camera}<strong>${editando ? 'Trocar a foto' : 'Foto das questões'}</strong><small>${editando ? 'Opcional. Sem foto nova, fica a atual.' : 'Tire uma foto ou escolha da galeria para comprovar.'}</small></span>
        </span>
      </label>
      <div class="dupla">
        <label class="campo"><span>Questões feitas</span><input name="quantidade" type="number" inputmode="numeric" min="1" max="${E.maxQuestoes}" required value="${r.quantidade}"></label>
        <label class="campo"><span>Acertos <small>(opcional)</small></span><input name="acertos" type="number" inputmode="numeric" min="0" max="${E.maxQuestoes}" value="${r.acertos ?? ''}"></label>
      </div>
      <label class="campo"><span>Dia</span><input name="dia" type="date" required value="${r.dia}" min="${somarDias(E.hoje, -E.diasParaTras)}" max="${E.hoje}"></label>
      <label class="campo"><span>Matéria <small>(opcional)</small></span><input name="materia" maxlength="60" list="materias" value="${r.materia || ''}" autocomplete="off" placeholder="Ex.: Português">
        <datalist id="materias">${materiasUsadas().map((m) => h`<option value="${m}">`)}</datalist></label>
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
  const maxMateria = p.materias[0] ? p.materias[0].questoes : 1;
  pintar(h`
    ${eu ? '' : h`<div class="pessoa-topo">${avatar(p.pessoa.nome, false, 'avatar-grande')}<h2 class="pessoa-nome">${p.pessoa.nome}</h2></div>`}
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
    ${p.materias.length ? h`
      <h2 class="titulo-secao">Por matéria</h2>
      <ul class="materias">${p.materias.map((m) => {
        const mp = pct(m.acertos, m.base_acertos);
        return h`<li><div class="materia-topo"><strong>${m.materia}</strong><span>${fmtNum(m.questoes)}${mp != null ? h` <small class="suave">· ${mp}%</small>` : ''}</span></div>
          <span class="barra" aria-hidden="true"><span data-largura="${Math.round((m.questoes * 100) / maxMateria)}"></span></span></li>`;
      })}</ul>` : ''}
    <h2 class="titulo-secao">Registros</h2>
    <ul class="posts" id="posts"></ul>
    <div class="botoes"><button type="button" class="botao secundario" data-acao="mais-registros" data-consulta="usuario=${pid}" data-sem-nome="1" hidden>Ver mais</button></div>`);
  const n = await carregarRegistros($('#posts'), `usuario=${pid}`, { semNome: true });
  if (!n) $('#posts').outerHTML = paraHtml(h`<p class="vazio">Nenhum registro ainda.${eu ? h` <a href="#/registrar">Registrar questões</a>` : ''}</p>`);
}

// ---------- Mais ----------
function telaMais() {
  const item = (href, titulo, texto) => h`<li><a class="menu-item" href="${href}"><span><strong>${titulo}</strong><br><span class="suave">${texto}</span></span>${ICO.seta}</a></li>`;
  moldura('mais', {
    titulo: 'Mais',
    conteudo: h`
      <p class="quem">Você entrou como <strong>${E.eu.nome}</strong> (${E.perfis[E.eu.perfil]}).</p>
      <ul class="menu">
        ${item('#/desafios', 'Desafios', ehAdmin() ? 'Criar e organizar as competições' : 'Ver as competições do grupo')}
        ${item('#/instalar', 'Instalar no celular', 'Deixar o app na tela inicial')}
        ${item('#/senha', 'Trocar minha senha', 'Escolher uma senha nova')}
      </ul>
      ${ehAdmin() ? h`
        <h2 class="titulo-secao">Administração</h2>
        <ul class="menu">
          ${item('#/usuarios', 'Participantes', 'Cadastrar amigos e criar senhas provisórias')}
        </ul>` : ''}
      <div class="botoes"><button type="button" class="botao secundario" data-acao="sair">Sair</button></div>`,
  });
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
  const lista = await api('GET', '/api/desafios');
  telaDesafios.lista = lista;
  $('#tela').innerHTML = paraHtml(h`
    ${lista.length ? h`<ul class="cartoes">
      ${lista.map((d) => h`<li class="cartao cartao-${d.situacao}">
        <div class="cartao-topo"><strong>${d.nome}</strong><span class="etiqueta">${SITUACAO_DESAFIO[d.situacao]}</span></div>
        <p class="suave">${dataBr(d.inicio)} a ${dataBr(d.fim)}${d.meta ? ` · meta de ${fmtNum(d.meta)} questões` : ''}</p>
        <div class="botoes">
          <a class="botao secundario" href="#/ranking?periodo=desafio&desafio=${d.id}">Ver ranking</a>
          ${ehAdmin() ? h`<button type="button" class="botao texto" data-acao="editar-desafio" data-id="${d.id}">Alterar</button>` : ''}
        </div>
      </li>`)}
    </ul>` : h`<p class="vazio">Nenhum desafio ainda.</p>`}
    ${ehAdmin() ? h`
      <h2 class="titulo-secao">Novo desafio</h2>
      <form data-form="novo-desafio" class="formulario" novalidate>
        ${formDesafio()}
        <div class="botoes"><button type="submit" class="botao primario">Criar desafio</button></div>
      </form>` : ''}`);
}

// ---------- Participantes ----------
async function telaUsuarios() {
  if (!ehAdmin()) { location.hash = '#/mais'; return; }
  moldura('usuarios', { titulo: 'Participantes', voltar: '#/mais', conteudo: carregando });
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
    <h2 class="titulo-secao">Cadastrar amigo</h2>
    <form data-form="novo-usuario" class="formulario" novalidate>
      <label class="campo"><span>Nome</span><input name="nome" required maxlength="80" autocomplete="off"></label>
      <label class="campo"><span>Nome de usuário</span><input name="usuario" required maxlength="30" autocapitalize="none" spellcheck="false" autocomplete="off"><small>Sem espaços nem acentos. É o que a pessoa digita para entrar.</small></label>
      <label class="campo"><span>Perfil</span><select name="perfil" required>
        <option value="participante">Participante: registra questões e vê o ranking</option>
        <option value="admin">Administrador: também cadastra pessoas e desafios</option>
      </select></label>
      ${campoSenha('senha', 'Senha provisória', 'new-password', `No mínimo ${E.senhaMin} caracteres. A pessoa é obrigada a trocar no primeiro acesso.`)}
      <div class="botoes"><button type="submit" class="botao primario">Cadastrar</button></div>
    </form>`);
}

// ---------- navegação ----------
const ROTAS = {
  ranking: telaRanking, mural: telaMural, registrar: telaFormRegistro, editar: telaFormRegistro, registro: telaRegistro,
  eu: telaPessoa, pessoa: telaPessoa, mais: telaMais, senha: telaSenha, instalar: telaInstalar,
  desafios: telaDesafios, usuarios: telaUsuarios,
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
  await proteger(() => tela(new URLSearchParams(consulta || ''), id ? Number(id) : undefined));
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
    await iniciarSessao();
  },
  async 'primeiro-acesso'(form) {
    senhasIguais(form, 'senha', 'senha2');
    await api('POST', '/api/primeiro-acesso', { nome: form.nome.value, usuario: form.usuario.value, senha: form.senha.value });
    location.hash = '#/ranking';
    await iniciarSessao();
    aviso('Pronto! Agora cadastre os amigos em Mais, Participantes.');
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
    fd.append('materia', form.materia.value);
    fd.append('observacao', form.observacao.value);
    if (arquivo) {
      const botao = form.querySelector('[type="submit"]');
      const rotulo = botao.textContent;
      botao.textContent = 'Preparando a foto…';
      try {
        const img = await carregarImagem(arquivo);
        fd.append('foto', await reduzir(img, 1600, 0.82), 'foto.jpg');
        fd.append('miniatura', await reduzir(img, 600, 0.75), 'miniatura.jpg');
        botao.textContent = 'Enviando…';
        await salvarRegistro(id, fd);
      } finally { botao.textContent = rotulo; }
    } else {
      await salvarRegistro(id, fd);
    }
    guardarMateria(form.materia.value.trim());
  },
  async 'novo-usuario'(form) {
    await api('POST', '/api/usuarios', { nome: form.nome.value, usuario: form.usuario.value, perfil: form.perfil.value, senha: form.senha.value });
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
    await api('POST', '/api/desafios', lerDesafio(form));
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
    location.hash = '';
    await iniciarSessao();
  },
  async 'tentar-de-novo'() { await iniciarSessao(); },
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
  'escolher-desafio'(el) { location.hash = `#/ranking?periodo=desafio&desafio=${el.value}`; },
  async 'previa-foto'(el) {
    const arquivo = el.files[0];
    const previa = $('#previa');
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
    if (t) t.textContent = 'Trocar a foto';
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
