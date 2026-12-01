# Acesso por e-mail no BlockLab

## Ambiente local com Mailpit

1. Inicie o aplicativo, o PostgreSQL e o Mailpit com `docker compose up -d --build`. Os valores padrão bastam para rodar localmente.
2. Abra [BlockLab](http://localhost:8080/) e escolha **Entrar**. Use um endereço de teste, como `learning@blocklab.test`.
3. Abra a [caixa de entrada do Mailpit](http://localhost:8025/). Confira o remetente **BlockLab** e abra o link. Na página do aplicativo, escolha **Confirmar acesso**.
4. Para verificar o formulário **Salve seu progresso**, abra um perfil novo do navegador e conclua a aula 1 antes de solicitar o link.

O Compose usa `mailpit:1025` na rede dos contêineres. Para executar o aplicativo no host com Maven, inicie as dependências com `docker compose up -d postgres mailpit` e execute `mvn spring-boot:run`. O aplicativo no host usa `localhost:1025` por padrão. Se alterar a porta SMTP publicada, configure `SMTP_PORT` para o processo Maven. Se alterar a porta da aplicação, ajuste `PUBLIC_URL` para o endereço que o navegador deve abrir.

| Variável | Valor local no Compose | Finalidade |
| --- | --- | --- |
| `APP_PORT` | `8080` | Porta do aplicativo no host |
| `PUBLIC_URL` | `http://localhost:8080` | Endereço incluído nos links de acesso |
| `MAILPIT_UI_PORT` | `8025` | Porta da caixa de entrada no host |
| `MAILPIT_SMTP_PORT` | `1025` | Porta SMTP publicada no host |
| `SMTP_HOST` e `SMTP_PORT` | `mailpit` e `1025` | Endereço SMTP visto pelo aplicativo |
| `SMTP_FROM` | `login@blocklab.test` | Endereço do remetente exibido com o nome BlockLab |

## Produção com SMTP autenticado

1. Configure o endereço HTTPS público em `PUBLIC_URL`. Use o mesmo endereço que as pessoas digitam para abrir o aplicativo.
2. Cadastre e verifique o endereço de envio no provedor SMTP. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` e `SMTP_FROM` no gerenciador de segredos ou nas variáveis do ambiente de produção. `SMTP_FROM` recebe só o endereço de e-mail. O aplicativo adiciona o nome BlockLab.
3. Para um provedor que usa STARTTLS na porta 587, configure `SMTP_AUTH=true`, `SMTP_STARTTLS=true` e `SMTP_PORT=587`.
4. Defina `PRIVACY_CONTROLLER` e `PRIVACY_EMAIL` com a identidade e o contato público do responsável pelo serviço. Em instalações com Compose, suba apenas `postgres` e `app` com `docker compose up -d --build postgres app`. O Mailpit serve para o ambiente local.
5. Valide a entrega usando um endereço de teste autorizado. Confira em um navegador separado se o link abre o domínio correto e exige confirmação. O link funciona uma vez e expira em 15 minutos.

O aplicativo aceita pedidos sem informar se o endereço já tem conta. Após várias tentativas em pouco tempo, ele pode aceitar o pedido sem emitir outro link. Para diagnosticar falhas de entrega, confira o destino SMTP, as credenciais, o remetente autorizado e as configurações STARTTLS. Evite compartilhar o link ou o conteúdo de mensagens de acesso ao reportar falhas.
