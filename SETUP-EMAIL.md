# E-mails da conta BlockLab

## Ambiente local com Mailpit

1. Inicie o aplicativo, o PostgreSQL e o Mailpit com `docker compose up -d --build`. Os valores padrão bastam para rodar localmente.
2. Abra [BlockLab](http://localhost:8080/), escolha **Entrar** e depois **Criar conta**. Informe nome, apelido, um endereço de teste como `learning@blocklab.test` e uma senha forte.
3. Abra a [caixa de entrada do Mailpit](http://localhost:8025/). Na mensagem **Confirme seu e-mail no BlockLab**, abra o link e confirme no aplicativo. O link funciona uma vez e expira em 24 horas.
4. Saia da conta e entre novamente com e-mail e senha. Use **Esqueci minha senha** para receber **Redefina sua senha no BlockLab**. O link funciona uma vez e expira em 30 minutos. Depois de salvar a nova senha, as outras sessões precisam entrar novamente.
5. Tente cadastrar o mesmo endereço com outro apelido. O formulário mostra a mesma mensagem de encaminhamento, e a caixa recebe **Tentativa de cadastro no BlockLab** para avisar o titular. Esse aviso não contém link e não altera a conta.
6. Para verificar **Salve seu progresso**, conclua a aula 1 em um perfil novo do navegador antes de criar a conta. O progresso é sincronizado após a confirmação.

Contas existentes sem senha podem usar **Esqueci minha senha** para definir a primeira senha e recuperar seu progresso.

O Compose usa `mailpit:1025` na rede dos contêineres. Para executar o aplicativo no host com Maven, inicie as dependências com `docker compose up -d postgres mailpit` e execute `mvn spring-boot:run`. O aplicativo no host usa `localhost:1025` por padrão. Se alterar a porta SMTP publicada, configure `SMTP_PORT` para o processo Maven. Se alterar a porta da aplicação, ajuste `PUBLIC_URL` para o endereço que o navegador deve abrir.

| Variável | Valor local no Compose | Finalidade |
| --- | --- | --- |
| `APP_PORT` | `8080` | Porta do aplicativo no host |
| `PUBLIC_URL` | `http://localhost:8080` | Endereço incluído nos links de confirmação e redefinição |
| `MAILPIT_UI_PORT` | `8025` | Porta da caixa de entrada no host |
| `MAILPIT_SMTP_PORT` | `1025` | Porta SMTP publicada no host |
| `SMTP_HOST` e `SMTP_PORT` | `mailpit` e `1025` | Endereço SMTP visto pelo aplicativo |
| `SMTP_FROM` | `login@blocklab.test` | Endereço do remetente exibido com o nome BlockLab |

## Produção com SMTP autenticado

1. Configure o endereço HTTPS público em `PUBLIC_URL`. Use o mesmo endereço que as pessoas digitam para abrir o aplicativo.
2. Cadastre e verifique o endereço de envio no provedor SMTP. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` e `SMTP_FROM` no gerenciador de segredos ou nas variáveis do ambiente de produção. `SMTP_FROM` recebe só o endereço de e-mail. O aplicativo adiciona o nome BlockLab.
3. Para um provedor que usa STARTTLS na porta 587, configure `SMTP_AUTH=true`, `SMTP_STARTTLS=true` e `SMTP_PORT=587`.
4. Defina `PRIVACY_CONTROLLER` e `PRIVACY_EMAIL` com a identidade e o contato público do responsável pelo serviço. Em instalações com Compose, suba apenas `postgres` e `app` com `docker compose up -d --build postgres app`. O Mailpit serve para o ambiente local.
5. Valide os três tipos de mensagem em um ambiente de teste com Mailpit. Abra a confirmação e a redefinição em um navegador separado e confira o domínio e a ação que cada link oferece.

As respostas de cadastro e recuperação preservam a privacidade de quem já tem conta. Os limites de envio podem aceitar o pedido sem gerar outro e-mail. Para diagnosticar falhas de entrega, confira o destino SMTP, as credenciais, o remetente autorizado e as configurações STARTTLS. Ao reportar falhas, proteja os links e o conteúdo das mensagens.
