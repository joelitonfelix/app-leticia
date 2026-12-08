# Study Rats

Contagem de questões entre amigos, no estilo dos apps de desafio de academia: cada pessoa registra quantas
questões fez, com uma foto para comprovar, e o ranking mostra quem fez mais em cada **desafio** e nos
**últimos 7 dias**. Funciona no navegador e pode ser instalado no celular como aplicativo (PWA).

## O que tem

- **Desafios**: cada desafio tem nome, data de início e de fim, meta total de questões por pessoa (opcional),
  participantes, ranking e mural. Quem cria recebe um **código de convite** (ou um link) para mandar aos amigos.
  Uma pessoa pode estar em vários desafios ao mesmo tempo, e as questões que ela registra contam em todos.
  (No código e no banco, o desafio continua se chamando "grupo".)
- **Ranking** com duas abas (Desafio e 7 dias), medalhas, dias estudados, % de acertos, quanto falta para passar
  quem está na frente e o quanto cada um já cumpriu da meta. Em empate de questões, fica na frente quem tem a
  maior % de acertos. Quando o desafio acaba, abre com o **pódio**.
- **Registrar**: um check-in por dia (de hoje ou de ontem), com quantidade de questões, acertos (opcional),
  observação, **foto obrigatória** e uma segunda foto opcional. As fotos são reduzidas no próprio celular.
- **Mural**: feed compacto dos check-ins do desafio, separado por dia, com a foto pequena ao lado e curtidas.
  Carrega mais sozinho ao rolar a tela. A aba Desafio do ranking também mostra os check-ins do período.
- **Foto de perfil**: cada pessoa escolhe a sua em Configurações (recortada em quadrado e reduzida no aparelho).
- **Meu desempenho**: sequência de dias seguidos, totais de hoje, 7 dias, 30 dias e geral, melhor dia,
  e aproveitamento. Dá para ver o desempenho de cada amigo tocando no nome dele.

## Quem faz o quê

| Perfil | Pode |
| --- | --- |
| Qualquer pessoa | Criar desafios, entrar em desafios com código, convidar amigos; registrar, alterar e excluir os próprios registros; ver ranking e mural dos seus desafios; curtir |
| Dono do desafio | No desafio dele: mudar nome, datas e meta, gerar um código novo, tirar pessoas, passar a posse e excluir o desafio |
| Administrador (do app) | Cuidar das contas: criar contas, definir senha provisória, desativar pessoas e excluir registros indevidos |

Ninguém vê fotos, registros ou o desempenho de quem não está em nenhum desafio com ela.

## Acesso

- Login por nome de usuário e senha (mínimo de 8 caracteres).
- No primeiro acesso ao app recém-instalado, a tela pede para criar a administradora e o primeiro desafio.
- Quem abre o endereço do site vê a página de apresentação e pode **criar a própria conta**, sem precisar da
  administradora. Depois cria um desafio ou entra no de alguém com o código de convite.
- Com o link de convite (`…/#/convite/CODIGO`), a pessoa cria a conta e já entra direto no desafio.
- A administradora também pode criar contas com uma senha provisória; a pessoa é obrigada a trocá-la ao entrar.
- Cinco senhas erradas seguidas bloqueiam o usuário por 15 minutos.
- Quem esquecer a senha pede à administradora uma nova senha provisória (Configurações, Contas, Nova senha).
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

## E-mail e "esqueci minha senha"

- No cadastro, o e-mail é obrigatório e o WhatsApp é opcional. Quem já tinha conta vê um aviso para cadastrar
  o e-mail (Configurações → E-mail e WhatsApp). Dá para entrar com o usuário ou com o e-mail.
- "Esqueci minha senha" manda um link que vale por 1 hora e só pode ser usado uma vez (até 3 pedidos por hora).
- O envio é pela API da Brevo (o Railway bloqueia SMTP nos planos Free e Hobby). Variáveis no Railway:
  - `BREVO_API_KEY`: a chave de API da Brevo;
  - `EMAIL_REMETENTE`: o e-mail remetente verificado na Brevo.
  Sem elas, o app funciona e a tela de "esqueci minha senha" avisa para pedir uma senha provisória à administradora.
- O link usa o domínio público do Railway (`RAILWAY_PUBLIC_DOMAIN`, automático) ou `APP_URL`, se definido.
