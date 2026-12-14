# Operação do Abby Licit

Como implantar, atualizar, olhar os logs, restaurar um backup e trocar segredos. Tudo o que está aqui foi rodado nesta máquina (`170.244.16.21`, domínio `abbylicit.abbysystems.com.br`), que também atende outros sistemas: o Abby Licit tem projeto Compose próprio (`abby-licit-prod`), rede própria e não toca em nenhum outro container, banco ou porta.

## O que roda

| Serviço | Para quê | Porta no servidor |
| --- | --- | --- |
| `api` | Fastify, login e rotas do painel | `127.0.0.1:18210` |
| `web` | Painel (arquivos estáticos) | `127.0.0.1:18211` |
| `worker` | Coleta, triagem, IA, ranking, diários, alertas e comandos do Telegram | nenhuma |
| `postgres` | PostgreSQL 16 com pgvector (volume `pgdata`) | nenhuma |
| `redis` | Filas, com persistência (volume `redisdata`) | nenhuma |
| `s3` | SeaweedFS com API S3 para PDFs de editais e diários (volume `s3data`) | nenhuma |
| `migrar`, `s3-bucket` | Passos de uma execução só: migrações e criação do bucket | nenhuma |

Só `api` e `web` publicam porta, e só em `127.0.0.1`: quem atende a internet é o Nginx do servidor, com HTTPS. O `s3` não tem login e só é alcançável pela rede interna do projeto (não é exposto); por isso não guarde nele nada que não possa ser lido por quem entra num container do projeto.

## Primeira implantação

1. **Clone limpo para produção**, separado da pasta de desenvolvimento, para nunca subir trabalho pela metade:

   ```bash
   git clone git@github.com:wellingtoncoswc-costa/abby-licit.git ~/abby-licit-prod
   cd ~/abby-licit-prod
   ```

2. **Segredos**: copie `infra/.env.exemplo` para `infra/.env` (fora do git) e preencha. Gere os dois segredos assim:

   ```bash
   openssl rand -base64 36 | tr -d '/+=' # POSTGRES_PASSWORD
   openssl rand -base64 48 | tr -d '/+=' # SESSAO_SEGREDO (mínimo de 32 caracteres)
   chmod 600 infra/.env
   ```

   `ANTHROPIC_API_KEY` e `TELEGRAM_BOT_TOKEN` podem ficar vazios no começo: sem a chave não há classificação nem ficha, e sem o token não há alertas, mas o resto funciona.

3. **Subir** (constrói as imagens, roda as migrações e só então sobe a API):

   ```bash
   docker compose -f infra/docker-compose.prod.yml --env-file infra/.env up -d --build
   docker compose -f infra/docker-compose.prod.yml --env-file infra/.env ps
   curl -s http://127.0.0.1:18210/saude   # {"ok":true,"redis":"ok","banco":"ok","armazenamento":"ok"}
   ```

   A primeira construção leva uns 6 minutos e as imagens ocupam cerca de 1,4 GB.

4. **Dados iniciais** (só na primeira vez): municípios do IBGE e a empresa de exemplo, que você edita em Configurações (nome, porte, CNAEs, raio). Depois o seu usuário, com senha pedida no terminal:

   ```bash
   alias abby='docker compose -f infra/docker-compose.prod.yml --env-file infra/.env'
   abby exec api npm run db:seed -w @abby-licit/db
   abby exec api npm run usuario:criar -- seu@email.com "Seu Nome"   # sem -T: precisa de terminal
   ```

5. **Nginx e certificado**, uma vez (precisa de `sudo`). São dois arquivos, porque o certificado ainda não existe quando o certbot é chamado: o `nginx -t` falha se o vhost de HTTPS for ativado antes dele, e **um vhost quebrado habilitado derruba o Nginx inteiro na próxima reinicialização**, com os outros sites juntos. Por isso, ative a etapa 1, peça o certificado e só então troque pelo vhost completo:

   ```bash
   cd ~/abby-licit-prod
   # Etapa 1: só a porta 80.
   sudo cp infra/nginx/abby-licit.etapa1.conf.exemplo /etc/nginx/sites-available/abby-licit
   sudo ln -sf /etc/nginx/sites-available/abby-licit /etc/nginx/sites-enabled/abby-licit
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot certonly --nginx -d abbylicit.abbysystems.com.br
   # Etapa 2: o vhost completo, com HTTPS (só depois de o certificado existir).
   sudo cp infra/nginx/abby-licit.conf.exemplo /etc/nginx/sites-available/abby-licit
   sudo nginx -t && sudo systemctl reload nginx
   ```

   Se o `nginx -t` falhar em qualquer passo, **não** recarregue nem reinicie: desfaça com `sudo rm /etc/nginx/sites-enabled/abby-licit` e confira de novo. O DNS de `abbylicit.abbysystems.com.br` já aponta para este servidor. A renovação do certificado é a do `certbot` da máquina, a mesma dos outros sites.

6. **Backup diário** (com o seu usuário, sem `sudo`):

   ```bash
   mkdir -p ~/backups/abby-licit
   ( crontab -l 2>/dev/null; echo '30 2 * * * /home/vipsfibra/abby-licit-prod/infra/backup.sh >> /home/vipsfibra/backups/abby-licit/backup.log 2>&1' ) | crontab -
   ```

7. **Telegram**: crie o bot no @BotFather, ponha o token em `infra/.env` (`TELEGRAM_BOT_TOKEN`), reinicie o worker (`abby up -d worker`), mande `/start` ao bot e cole o id do chat em Configurações > Alertas. Mantenha **uma** instância do worker.

## Atualizar

```bash
cd ~/abby-licit-prod && git pull
abby up -d --build      # reconstrói só o que mudou; o passo "migrar" roda antes da API
abby ps
```

Se uma migração falhar, o `migrar` termina com erro e a API **não** sobe (a versão antiga continua rodando até você corrigir). Veja `abby logs migrar`.

## Ver logs e estado

```bash
abby logs -f worker          # coleta, triagem, IA, alertas
abby logs --tail 100 api
abby ps
```

Na tela **Saúde** do painel: últimas coletas, diários, custo de IA por dia e alertas do sistema. Alertas de sistema (coleta parada há 3 horas, diário falhando ou parado, custo da IA em 80% e 100% do teto, backup que falhou) chegam pelo Telegram em até 5 minutos, desde que o token e o chat estejam configurados; sem eles ficam só na tela Saúde.

## Backup e restauração

`infra/backup.sh` faz `pg_dump` compactado em `BACKUP_DIR` (padrão `~/backups/abby-licit`), confere o arquivo, guarda por `BACKUP_RETENCAO_DIAS` (14) e, se `BACKUP_S3_*` estiver preenchido, envia a cópia para um bucket **de outro servidor** (por exemplo, Cloudflare R2) e aplica a mesma retenção lá. Se qualquer passo falhar, ele grava um alerta de sistema e sai com erro.

> Sem `BACKUP_S3_BUCKET`, o backup fica na mesma máquina do banco e **não protege contra perder o servidor**. Crie um bucket e preencha `BACKUP_S3_BUCKET`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_ACCESS_KEY` e `BACKUP_S3_SECRET_KEY` em `infra/.env`.

Os PDFs guardados no `s3` não entram no `pg_dump`; eles podem ser baixados de novo do PNCP. Se quiser copiá-los também, faça backup do volume `abby-licit-prod_s3data`.

**Restaurar numa base de teste** (comandos conferidos contra um backup real: 1405 editais e as demais tabelas bateram):

```bash
ARQ=~/backups/abby-licit/abby_licit-AAAAMMDD-HHMMSS.sql.gz
abby exec -T postgres psql -U abby -d postgres -c "create database abby_restauracao_teste"
gunzip -c "$ARQ" | abby exec -T postgres psql -U abby -d abby_restauracao_teste -v ON_ERROR_STOP=1 -q
abby exec -T postgres psql -U abby -d abby_restauracao_teste -c "select count(*) from edital"
abby exec -T postgres psql -U abby -d postgres -c "drop database abby_restauracao_teste"
```

**Restaurar em produção** (perda do banco): pare o que escreve, apague o banco e recarregue:

```bash
abby stop api worker
abby exec -T postgres psql -U abby -d postgres -c "drop database abby_licit" -c "create database abby_licit"
gunzip -c "$ARQ" | abby exec -T postgres psql -U abby -d abby_licit -v ON_ERROR_STOP=1 -q
abby up -d
```

## Trocar segredos

- **`SESSAO_SEGREDO`**: troque em `infra/.env` e rode `abby up -d api`. Todo mundo precisa entrar de novo.
- **`POSTGRES_PASSWORD`**: troque a senha no banco **antes** de mudar o arquivo: `abby exec -T postgres psql -U abby -d postgres -c "alter user abby password 'NOVA'"`; depois edite `infra/.env` e rode `abby up -d` (a `DATABASE_URL` dos serviços é montada com ela).
- **`ANTHROPIC_API_KEY`** e **`TELEGRAM_BOT_TOKEN`**: troque em `infra/.env` e rode `abby up -d worker api`. Para revogar um token do Telegram, use o @BotFather (`/revoke`).
- Nunca ponha `infra/.env`, `credentials.md` nem backups no repositório (ele é público).

## Problemas comuns

- **A API não sobe**: `abby logs migrar` (migração com erro) e `abby logs api` (variável faltando: o compose avisa o nome).
- **Painel abre mas nada carrega**: o Nginx precisa enviar `/api/` para `127.0.0.1:18210` com a barra final (veja o exemplo). `curl http://127.0.0.1:18210/saude` direto no servidor separa o problema do Nginx do problema da API.
- **Coleta com muitos 429**: o PNCP limita as requisições; o worker espera e tenta de novo sozinho. Se vier de outro programa na mesma máquina, a espera é maior.
- **Resumo e alertas não chegam**: token do bot, id do chat em Configurações > Alertas e uma única instância do worker.
- **Disco**: `docker system df`; os dados vivem nos volumes `abby-licit-prod_*`. Nunca rode `docker compose down -v` em produção: o `-v` apaga os volumes (o banco).
