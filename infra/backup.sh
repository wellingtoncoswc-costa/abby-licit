#!/usr/bin/env bash
# Backup diário do banco: pg_dump compactado, guardado nesta máquina e, se configurado, num bucket S3 (outro servidor).
# Uso (cron): infra/backup.sh      Variáveis: veja infra/.env.exemplo (BACKUP_*). ENV_FILE e PROJETO só para testes.
set -Eeuo pipefail   # -E: o trap de erro vale também dentro de funções

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$RAIZ/infra/.env}"
[ -f "$ENV_FILE" ] || { echo "Falta $ENV_FILE" >&2; exit 2; }
set -a; . "$ENV_FILE"; set +a

DESTINO="${BACKUP_DIR:-$HOME/backups/abby-licit}"
RETENCAO="${BACKUP_RETENCAO_DIAS:-14}"
COMPOSE=(docker compose -f "$RAIZ/infra/docker-compose.prod.yml" --env-file "$ENV_FILE")
[ -n "${PROJETO:-}" ] && COMPOSE+=(-p "$PROJETO")

# Se algo falhar, grava um alerta de sistema (o worker o manda pelo Telegram) e sai com erro para o cron registrar.
falhou() {
  local codigo=$? linha=$1
  echo "Backup falhou (linha $linha, código $codigo)." >&2
  "${COMPOSE[@]}" exec -T postgres psql -U abby -d abby_licit -v ON_ERROR_STOP=1 -c \
    "insert into alerta (empresa_id, tipo, payload) select empresa_id, 'sistema', jsonb_build_object('chave', 'backup', 'mensagem', 'O backup do banco falhou em $(date '+%d/%m %H:%M'). Veja o log do cron e rode infra/backup.sh à mão.') from configuracao" \
    >/dev/null 2>&1 || echo "Nem o alerta pôde ser gravado (banco fora do ar?)." >&2
  exit "$codigo"
}
trap 'falhou $LINENO' ERR

mkdir -p "$DESTINO"
NOME="abby_licit-$(date +%Y%m%d-%H%M%S).sql.gz"
ARQUIVO="$DESTINO/$NOME"

# Despeja, compacta e confere antes de apagar qualquer backup antigo.
"${COMPOSE[@]}" exec -T postgres pg_dump -U abby -d abby_licit --no-owner | gzip -9 > "$ARQUIVO.parcial"
gzip -t "$ARQUIVO.parcial"
[ "$(stat -c %s "$ARQUIVO.parcial")" -gt 1000 ] || { echo "Backup pequeno demais" >&2; false; }
mv "$ARQUIVO.parcial" "$ARQUIVO"
echo "Backup local: $ARQUIVO ($(du -h "$ARQUIVO" | cut -f1))"

if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
  aws_s3() {
    docker run --rm -e AWS_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY" -e AWS_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_KEY" -e AWS_DEFAULT_REGION=auto \
      -v "$DESTINO:/backup:ro" amazon/aws-cli --endpoint-url "$BACKUP_S3_ENDPOINT" "$@"
  }
  aws_s3 s3 cp "/backup/$NOME" "s3://$BACKUP_S3_BUCKET/abby-licit/$NOME" --only-show-errors
  echo "Backup enviado para s3://$BACKUP_S3_BUCKET/abby-licit/$NOME"
  # Retenção no bucket: apaga o que for mais velho que $RETENCAO dias (o nome do arquivo traz a data).
  CORTE="$(date -d "-$RETENCAO days" +%Y%m%d)"
  aws_s3 s3 ls "s3://$BACKUP_S3_BUCKET/abby-licit/" | awk '{print $4}' | while read -r f; do
    d="${f#abby_licit-}"; d="${d%%-*}"
    [[ "$d" =~ ^[0-9]{8}$ ]] && [ "$d" -lt "$CORTE" ] && aws_s3 s3 rm "s3://$BACKUP_S3_BUCKET/abby-licit/$f" --only-show-errors
  done || true
else
  echo "Aviso: BACKUP_S3_BUCKET vazio, o backup ficou só nesta máquina." >&2
fi

# Retenção local.
find "$DESTINO" -name 'abby_licit-*.sql.gz' -mtime "+$RETENCAO" -delete
