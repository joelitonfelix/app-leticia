# Study Rats

Contagem de questões entre amigos, no estilo dos apps de desafio de academia: cada pessoa registra quantas
questões fez, com uma foto para comprovar, e o ranking mostra quem fez mais nos **últimos 7 dias**, nos
**últimos 30 dias** e no **período de cada desafio**. Funciona no navegador e pode ser instalado no celular
como aplicativo (PWA).

## O que tem

- **Grupos**: cada grupo tem os seus membros, o seu ranking, o seu mural e os seus desafios. Uma pessoa pode
  estar em vários grupos ao mesmo tempo, e as questões que ela registra contam em todos eles. Quem cria o grupo
  recebe um **código de convite** (ou um link) para mandar aos amigos.
- **Ranking** com quatro abas (7 dias, mês, 30 dias e desafio), medalhas, dias estudados, % de acertos e quanto falta
  para passar quem está na frente. Em desafio com meta, mostra o quanto cada um já cumpriu.
- **Registrar**: quantidade de questões, acertos (opcional), dia, observação e **foto
  obrigatória**. A foto é reduzida no próprio celular antes de enviar.
- **Mural**: feed compacto dos check-ins do grupo, separado por dia, com a foto pequena ao lado e curtidas.
  Carrega mais sozinho ao rolar a tela. Cada desafio também tem o seu feed, abaixo do ranking.
- **Meta mensal**: todo grupo nasce com a meta de 1000 questões por pessoa no mês (de 1º ao último dia);
  o dono muda ou tira. Aparece na aba Mês do ranking.
- **Foto de perfil**: cada pessoa escolhe a sua em Mais (recortada em quadrado e reduzida no aparelho).
- **Meu desempenho**: sequência de dias seguidos, totais de hoje, 7 dias, 30 dias e geral, melhor dia,
  e aproveitamento. Dá para ver o desempenho de cada amigo tocando no nome dele.
- **Desafios**: competições do grupo com início, fim e meta opcional, criadas por quem é dono do grupo.

## Quem faz o quê

| Perfil | Pode |
| --- | --- |
| Qualquer pessoa | Criar grupos, entrar em grupos com código, convidar amigos; registrar, alterar e excluir os próprios registros; ver ranking, mural e desafios dos seus grupos; curtir |
| Dono do grupo | No grupo dele: criar desafios, mudar o nome, gerar um código novo, tirar pessoas, passar a posse e excluir o grupo |
| Administrador (do app) | Cuidar das contas: criar contas, definir senha provisória, desativar pessoas e excluir registros indevidos |

Ninguém vê fotos, registros ou o desempenho de quem não está em nenhum grupo com ela.

## Acesso

- Login por nome de usuário e senha (mínimo de 8 caracteres).
- No primeiro acesso ao app recém-instalado, a tela pede para criar a administradora e o primeiro grupo.
- Quem abre o endereço do site vê a página de apresentação e pode **criar a própria conta**, sem precisar da
  administradora. Depois cria um grupo ou entra no de alguém com o código de convite.
- Com o link de convite (`…/#/convite/CODIGO`), a pessoa cria a conta e já entra direto no grupo.
- A administradora também pode criar contas com uma senha provisória; a pessoa é obrigada a trocá-la ao entrar.
- Cinco senhas erradas seguidas bloqueiam o usuário por 15 minutos.
- Quem esquecer a senha pede à administradora uma nova senha provisória (Mais, Contas, Nova senha).
- Um check-in por dia por pessoa, e só de hoje ou de ontem. Só dá para alterar os registros de hoje e de ontem (os mais antigos ainda podem ser excluídos).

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
`pg_dump "$DATABASE_URL" > study-rats.sql`. Na Railway, vale ligar os backups do banco.
