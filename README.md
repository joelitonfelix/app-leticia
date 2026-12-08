# App Letícia

Contagem de questões entre amigos, no estilo dos apps de desafio de academia: cada pessoa registra quantas
questões fez, com uma foto para comprovar, e o ranking mostra quem fez mais nos **últimos 7 dias**, nos
**últimos 30 dias** e no **período de cada desafio**. Funciona no navegador e pode ser instalado no celular
como aplicativo (PWA).

## O que tem

- **Ranking** com três abas (7 dias, 30 dias e desafio), medalhas, dias estudados, % de acertos e quanto falta
  para passar quem está na frente. Em desafio com meta, mostra o quanto cada um já cumpriu.
- **Registrar**: quantidade de questões, acertos (opcional), matéria (opcional), dia, observação e **foto
  obrigatória**. A foto é reduzida no próprio celular antes de enviar.
- **Mural**: os registros de todo mundo com a foto, e curtidas.
- **Meu desempenho**: sequência de dias seguidos, totais de hoje, 7 dias, 30 dias e geral, melhor dia,
  aproveitamento e questões por matéria. Dá para ver o desempenho de cada amigo tocando no nome dele.
- **Desafios**: competições com início, fim e meta opcional, criadas pela administradora.

## Quem faz o quê

| Perfil | Pode |
| --- | --- |
| Participante | Registrar, alterar e excluir os próprios registros; ver ranking, mural e desafios; curtir |
| Administrador | Tudo acima, mais: cadastrar pessoas, definir senha provisória, criar desafios e excluir registros indevidos |

## Acesso

- Login por nome de usuário e senha (mínimo de 8 caracteres).
- No primeiro acesso ao app recém-instalado, a tela pede para criar a administradora.
- A administradora cadastra os amigos com uma senha provisória; cada um é obrigado a criar a própria senha ao entrar.
- Cinco senhas erradas seguidas bloqueiam o usuário por 15 minutos.
- Quem esquecer a senha pede à administradora uma nova senha provisória (Mais, Participantes, Nova senha).
- Só dá para registrar questões de hoje ou dos últimos 60 dias.

## Como roda

- Node.js 20 ou mais novo, Express e Postgres. Sem etapa de build.
- As tabelas são criadas sozinhas na primeira vez que o app sobe.
- As fotos ficam guardadas no próprio banco (cada uma com cerca de 200 a 400 KB depois de reduzida).
- Datas seguem o fuso `America/Fortaleza` (variável `FUSO`).

### Railway

1. Novo projeto, "Deploy from GitHub repo", este repositório.
2. No mesmo projeto, adicionar um banco Postgres.
3. No serviço do app, criar a variável `DATABASE_URL` com o valor `${{Postgres.DATABASE_URL}}`.
4. Em Settings, Networking, gerar um domínio público.
5. Abrir o endereço e criar a administradora.

### No computador

```
npm install
DATABASE_URL=postgres://usuario:senha@localhost:5432/app_leticia npm start
```

### Testes

```
DATABASE_URL_TESTE=postgres://usuario:senha@localhost:5432/app_leticia_teste npm test
```

O banco indicado em `DATABASE_URL_TESTE` é apagado e recriado a cada execução. Use um banco só de teste.

## Cópia de segurança

Todos os dados, inclusive as fotos, estão no Postgres. Para copiar:
`pg_dump "$DATABASE_URL" > app-leticia.sql`. Na Railway, vale ligar os backups do banco.
