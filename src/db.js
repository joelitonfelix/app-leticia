const { Pool, types } = require('pg');

// Datas (tipo DATE) chegam como texto 'AAAA-MM-DD', sem conversão de fuso.
types.setTypeParser(1082, (v) => v);
// COUNT/SUM chegam como número.
types.setTypeParser(20, (v) => Number(v));
types.setTypeParser(1700, (v) => Number(v));

function criarPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta a variável DATABASE_URL (endereço do banco Postgres).');
  const local = /localhost|127\.0\.0\.1|\.railway\.internal|sslmode=disable/.test(url) || url.includes('host=/');
  return new Pool({
    connectionString: url,
    ssl: local || process.env.PGSSL === 'off' ? false : { rejectUnauthorized: false },
    max: 8,
  });
}

const MIGRACOES = [
  `
  create table usuarios (
    id serial primary key,
    usuario text not null unique,
    nome text not null,
    senha_hash text not null,
    perfil text not null check (perfil in ('admin','participante')),
    ativo boolean not null default true,
    trocar_senha boolean not null default false,
    falhas int not null default 0,
    bloqueado_ate timestamptz,
    criado_em timestamptz not null default now()
  );
  create table sessoes (
    token_hash text primary key,
    usuario_id int not null references usuarios(id) on delete cascade,
    criado_em timestamptz not null default now(),
    expira_em timestamptz not null
  );
  create index sessoes_usuario on sessoes(usuario_id);
  create table desafios (
    id serial primary key,
    nome text not null,
    inicio date not null,
    fim date not null,
    meta int check (meta is null or meta > 0),
    criado_por int references usuarios(id),
    criado_em timestamptz not null default now(),
    check (fim >= inicio)
  );
  create table registros (
    id serial primary key,
    usuario_id int not null references usuarios(id) on delete cascade,
    dia date not null,
    quantidade int not null check (quantidade > 0),
    acertos int check (acertos is null or (acertos >= 0 and acertos <= quantidade)),
    materia text,
    observacao text,
    foto bytea not null,
    foto_mime text not null,
    miniatura bytea not null,
    miniatura_mime text not null,
    criado_em timestamptz not null default now(),
    atualizado_em timestamptz not null default now()
  );
  create index registros_dia on registros(dia);
  create index registros_usuario_dia on registros(usuario_id, dia);
  create table curtidas (
    registro_id int not null references registros(id) on delete cascade,
    usuario_id int not null references usuarios(id) on delete cascade,
    em timestamptz not null default now(),
    primary key (registro_id, usuario_id)
  );
  `,
  // Grupos: cada grupo tem os seus membros, o seu ranking, o seu mural e os seus desafios.
  // Quem já usava o app vai para um "Grupo principal"; os desafios que existiam ficam nele.
  `
  create table grupos (
    id serial primary key,
    nome text not null,
    codigo text not null unique,
    criado_por int references usuarios(id) on delete set null,
    criado_em timestamptz not null default now()
  );
  create table membros (
    grupo_id int not null references grupos(id) on delete cascade,
    usuario_id int not null references usuarios(id) on delete cascade,
    papel text not null default 'membro' check (papel in ('dono','membro')),
    entrou_em timestamptz not null default now(),
    primary key (grupo_id, usuario_id)
  );
  create index membros_usuario on membros(usuario_id);
  alter table desafios add column grupo_id int references grupos(id) on delete cascade;
  do $$
  declare g int; c text := '';
  begin
    if exists(select 1 from usuarios) then
      for i in 1..6 loop
        c := c || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1);
      end loop;
      insert into grupos (nome, codigo, criado_por)
        values ('Grupo principal', c, (select min(id) from usuarios where perfil = 'admin'))
        returning id into g;
      insert into membros (grupo_id, usuario_id, papel)
        select g, id, case when perfil = 'admin' then 'dono' else 'membro' end from usuarios;
      update desafios set grupo_id = g;
    end if;
  end $$;
  alter table desafios alter column grupo_id set not null;
  create index desafios_grupo on desafios(grupo_id);
  `,
  // Foto de perfil: fica numa tabela à parte para não pesar nas consultas de usuários.
  // foto_em muda a cada troca e serve de "versão" no endereço da foto (o navegador guarda em cache).
  `
  alter table usuarios add column foto_em timestamptz;
  create table fotos_perfil (
    usuario_id int primary key references usuarios(id) on delete cascade,
    foto bytea not null,
    mime text not null
  );
  `,
  // Meta mensal do grupo (questões por pessoa no mês do calendário). Já nasce com 1000; o dono muda ou tira.
  `
  alter table grupos add column meta_mensal int default 1000 check (meta_mensal is null or meta_mensal > 0);
  create index registros_dia_id on registros(dia desc, id desc);
  `,
  // Segunda foto do registro (opcional): por exemplo, o print das métricas da plataforma de questões.
  `
  alter table registros add column foto2 bytea, add column foto2_mime text;
  `,
  // Grupo e desafio viram uma coisa só: o desafio (com nome, código, início, fim e meta total).
  // A tabela grupos passa a guardar as datas e a meta. Cada grupo (com o nome dele) fica com as datas do desafio atual (ou do
  // próximo, ou o último); os outros desafios do grupo viram desafios próprios, com as mesmas pessoas.
  // Grupo sem desafio ganha 30 dias a partir de quando foi criado. A meta mensal deixa de ser usada.
  `
  alter table grupos add column inicio date, add column fim date, add column meta int check (meta is null or meta > 0);
  do $$
  declare
    d record; novo int; c text; hoje date := (now() at time zone 'America/Fortaleza')::date;
  begin
    for d in
      select x.*, row_number() over (partition by x.grupo_id order by
               (case when hoje between x.inicio and x.fim then 0 when hoje < x.inicio then 1 else 2 end),
               (case when hoje <= x.fim then x.fim end), x.fim desc, x.id desc) as ordem
        from desafios x
    loop
      if d.ordem = 1 then
        update grupos set inicio = d.inicio, fim = d.fim, meta = d.meta where id = d.grupo_id;
      else
        loop
          c := '';
          for i in 1..6 loop
            c := c || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1);
          end loop;
          exit when not exists(select 1 from grupos where codigo = c);
        end loop;
        insert into grupos (nome, codigo, criado_por, inicio, fim, meta)
          values (d.nome, c, d.criado_por, d.inicio, d.fim, d.meta) returning id into novo;
        insert into membros (grupo_id, usuario_id, papel, entrou_em)
          select novo, usuario_id, papel, entrou_em from membros where grupo_id = d.grupo_id;
      end if;
    end loop;
  end $$;
  update grupos set inicio = (criado_em at time zone 'America/Fortaleza')::date where inicio is null;
  update grupos set fim = inicio + 29 where fim is null;
  alter table grupos alter column inicio set not null, alter column fim set not null,
    add constraint grupos_datas check (fim >= inicio);
  `,
  // 7: e-mail (para entrar e recuperar a senha) e WhatsApp; pedidos de "esqueci minha senha".
  `
  alter table usuarios add column email text, add column whatsapp text;
  create unique index usuarios_email on usuarios (lower(email));
  create table redefinicoes (
    token_hash text primary key,
    usuario_id int not null references usuarios(id) on delete cascade,
    criado_em timestamptz not null default now(),
    expira_em timestamptz not null,
    usado_em timestamptz
  );
  create index redefinicoes_usuario on redefinicoes (usuario_id, criado_em);
  `,
  // 8: ícone do desafio (emoji com cor de fundo, ou uma foto).
  `
  alter table grupos add column icone_emoji text, add column icone_cor text,
    add column icone bytea, add column icone_mime text, add column icone_em timestamptz;
  `,
  // 9: ratinhos (ícone do desafio e avatar de quem não usa foto).
  `
  alter table grupos add column icone_rato text;
  alter table usuarios add column avatar_rato text, add column avatar_cor text;
  `,
];

async function migrar(pool) {
  const c = await pool.connect();
  try {
    await c.query('select pg_advisory_lock(828001)');
    await c.query('create table if not exists versao_banco (versao int primary key, em timestamptz not null default now())');
    const { rows } = await c.query('select coalesce(max(versao), 0) as v from versao_banco');
    for (let i = rows[0].v; i < MIGRACOES.length; i++) {
      await c.query('begin');
      try {
        await c.query(MIGRACOES[i]);
        await c.query('insert into versao_banco (versao) values ($1)', [i + 1]);
        await c.query('commit');
      } catch (e) {
        await c.query('rollback');
        throw e;
      }
    }
  } finally {
    await c.query('select pg_advisory_unlock(828001)').catch(() => {});
    c.release();
  }
}

// Executa fn dentro de uma transação.
async function transacao(pool, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

module.exports = { criarPool, migrar, transacao };
