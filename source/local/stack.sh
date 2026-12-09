#!/usr/bin/env bash
# LOCAL ONLY. Runs a private copy of Cinna's backend for development and testing:
#   Postgres 17 · Supabase Auth (GoTrue, built from github.com/supabase/auth) · the gateway in gateway.mjs ·
#   a mailbox that catches every email (mailbox.py). Nothing here talks to the hosted project.
#
#   ./stack.sh start    start everything, apply supabase/migrations, write local/.env.local
#   ./stack.sh stop     stop everything (data is kept)
#   ./stack.sh reset    stop, delete the local database, start fresh
#   ./stack.sh status
#
# Paths to the binaries are environment variables so the script works on any machine:
#   PG_HOME      folder with bin/initdb, bin/pg_ctl, bin/postgres and lib/   (default: embedded-postgres npm build)
#   GOTRUE_BIN   Supabase Auth binary                                         (default: $STATE/bin/gotrue)
#   STATE        where data, logs and the local signing secret live           (default: ~/.cinna-local)
#   PG_USER      OS user that runs Postgres when this script runs as root     (default: pg)
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/.." && pwd)
STATE=${STATE:-$HOME/.cinna-local}
PG_HOME=${PG_HOME:-/home/claude/tools/pgpkg/package/native}
GOTRUE_BIN=${GOTRUE_BIN:-/home/claude/tools/bin/gotrue}
PG_USER=${PG_USER:-pg}
PGDATA="$STATE/pgdata"; LOGS="$STATE/logs"; RUN="$STATE/run"
DB="host=127.0.0.1 port=54322 user=postgres dbname=postgres"
SITE_URL=${SITE_URL:-http://127.0.0.1:8765}
mkdir -p "$LOGS" "$RUN"; chmod 755 "$STATE" "$LOGS" 2>/dev/null || true

as_pg() { if [ "$(id -u)" = 0 ]; then su "$PG_USER" -c "LD_LIBRARY_PATH=$PG_HOME/lib $*"; else LD_LIBRARY_PATH="$PG_HOME/lib" bash -c "$*"; fi; }
sql() { python3 -c 'import sys, psycopg; c = psycopg.connect(sys.argv[1], autocommit=True); c.execute(open(sys.argv[2]).read())' "$DB" "$1"; }
running() { [ -f "$RUN/$1.pid" ] && kill -0 "$(cat "$RUN/$1.pid")" 2>/dev/null; }
wait_for() { for _ in $(seq 1 60); do if curl -fs -o /dev/null "$1"; then return 0; fi; sleep 0.5; done; echo "timed out waiting for $1" >&2; return 1; }

secret() {
  [ -s "$STATE/jwt_secret" ] || { python3 -c 'import secrets; print(secrets.token_urlsafe(48))' > "$STATE/jwt_secret"; chmod 600 "$STATE/jwt_secret"; }
  cat "$STATE/jwt_secret"
}

mint() { # mint <role>: a long-lived local API key, shaped like a Supabase anon/service key
  python3 - "$1" "$(secret)" <<'PY'
import base64, hashlib, hmac, json, sys, time
role, key = sys.argv[1], sys.argv[2].encode()
b = lambda d: base64.urlsafe_b64encode(json.dumps(d, separators=(",", ":")).encode()).rstrip(b"=")
head, body = b({"alg": "HS256", "typ": "JWT"}), b({"iss": "cinna-local", "role": role, "iat": int(time.time()), "exp": int(time.time()) + 10 * 365 * 86400})
sig = base64.urlsafe_b64encode(hmac.new(key, head + b"." + body, hashlib.sha256).digest()).rstrip(b"=")
print((head + b"." + body + b"." + sig).decode())
PY
}

start_pg() {
  if [ ! -s "$PGDATA/PG_VERSION" ]; then
    mkdir -p "$PGDATA"; [ "$(id -u)" = 0 ] && chown "$PG_USER" "$PGDATA"; chmod 700 "$PGDATA"
    as_pg "$PG_HOME/bin/initdb -D $PGDATA -U postgres --auth=trust -E UTF8 --locale=C.UTF-8" > "$LOGS/initdb.log"
  fi
  touch "$LOGS/postgres.log"; [ "$(id -u)" = 0 ] && chown "$PG_USER" "$LOGS/postgres.log"
  as_pg "$PG_HOME/bin/pg_ctl -D $PGDATA -l $LOGS/postgres.log -o '-p 54322 -k /tmp -c listen_addresses=127.0.0.1' -w start" > /dev/null || true
  sql "$HERE/roles.sql"
}

start_mailbox() {
  running mailbox && return
  nohup python3 "$HERE/mailbox.py" "$REPO/supabase/templates" > "$LOGS/mailbox.log" 2>&1 & echo $! > "$RUN/mailbox.pid"
  wait_for http://127.0.0.1:2501/messages
}

start_auth() {
  running auth && return
  local T=http://127.0.0.1:2501/templates
  # CINNA_DEFAULT_TEMPLATES=1 mimics a hosted project without custom SMTP: Supabase's default emails,
  # whose links go through /auth/v1/verify and come back to the app with ?code=… (PKCE).
  local TEMPLATES=(GOTRUE_MAILER_NOTIFICATIONS_PASSWORD_CHANGED_ENABLED=false)
  if [ "${CINNA_DEFAULT_TEMPLATES:-0}" != 1 ]; then TEMPLATES=(
    GOTRUE_MAILER_TEMPLATES_CONFIRMATION=$T/confirmation.html GOTRUE_MAILER_SUBJECTS_CONFIRMATION="Confirm your Cinna account"
    GOTRUE_MAILER_TEMPLATES_RECOVERY=$T/recovery.html GOTRUE_MAILER_SUBJECTS_RECOVERY="Reset your Cinna password"
    GOTRUE_MAILER_TEMPLATES_EMAIL_CHANGE=$T/email_change.html GOTRUE_MAILER_SUBJECTS_EMAIL_CHANGE="Confirm your new email for Cinna"
    GOTRUE_MAILER_NOTIFICATIONS_PASSWORD_CHANGED_ENABLED=true GOTRUE_MAILER_TEMPLATES_PASSWORD_CHANGED_NOTIFICATION=$T/password_changed.html
    GOTRUE_MAILER_SUBJECTS_PASSWORD_CHANGED_NOTIFICATION="Your Cinna password was changed"
    GOTRUE_MAILER_NOTIFICATIONS_EMAIL_CHANGED_ENABLED=true GOTRUE_MAILER_TEMPLATES_EMAIL_CHANGED_NOTIFICATION=$T/email_changed.html
    GOTRUE_MAILER_SUBJECTS_EMAIL_CHANGED_NOTIFICATION="Your Cinna email address was changed"
  ); fi
  env -i PATH="$PATH" HOME="$HOME" \
    GOTRUE_API_HOST=127.0.0.1 PORT=9999 API_EXTERNAL_URL=http://127.0.0.1:54321 \
    GOTRUE_MAILER_URLPATHS_CONFIRMATION=/auth/v1/verify GOTRUE_MAILER_URLPATHS_INVITE=/auth/v1/verify \
    GOTRUE_MAILER_URLPATHS_RECOVERY=/auth/v1/verify GOTRUE_MAILER_URLPATHS_EMAIL_CHANGE=/auth/v1/verify \
    GOTRUE_DB_DRIVER=postgres DB_NAMESPACE=auth \
    DATABASE_URL="postgres://supabase_auth_admin:local-only@127.0.0.1:54322/postgres" \
    GOTRUE_SITE_URL="$SITE_URL" GOTRUE_URI_ALLOW_LIST="$SITE_URL/**" \
    GOTRUE_JWT_SECRET="$(secret)" GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated \
    GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role \
    GOTRUE_DISABLE_SIGNUP=false GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_EXTERNAL_PHONE_ENABLED=false \
    GOTRUE_MAILER_AUTOCONFIRM=false GOTRUE_MAILER_SECURE_EMAIL_CHANGE_ENABLED=true \
    GOTRUE_PASSWORD_MIN_LENGTH=10 \
    GOTRUE_SMTP_HOST=127.0.0.1 GOTRUE_SMTP_PORT=2500 GOTRUE_SMTP_ADMIN_EMAIL=accounts@cinna.local \
    GOTRUE_SMTP_SENDER_NAME=Cinna GOTRUE_SMTP_MAX_FREQUENCY=1s GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 \
    "${TEMPLATES[@]}" \
    GOTRUE_MFA_TOTP_ENROLL_ENABLED=true GOTRUE_MFA_TOTP_VERIFY_ENABLED=true GOTRUE_MFA_MAX_ENROLLED_FACTORS=10 \
    GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL=10 \
    GOTRUE_LOG_LEVEL=info \
    nohup "$GOTRUE_BIN" > "$LOGS/auth.log" 2>&1 & echo $! > "$RUN/auth.pid"
  wait_for http://127.0.0.1:9999/health
  sql "$HERE/roles_after_auth.sql"
}

migrate() {
  python3 - "$DB" "$REPO/supabase/migrations" <<'PY'
import pathlib, sys, psycopg
c = psycopg.connect(sys.argv[1], autocommit=True)
c.execute("create table if not exists public._local_migrations (name text primary key, applied_at timestamptz default now())")
c.execute("revoke all on public._local_migrations from anon, authenticated, service_role")
done = {r[0] for r in c.execute("select name from public._local_migrations")}
for f in sorted(pathlib.Path(sys.argv[2]).glob("*.sql")):
    if f.name in done: continue
    with c.transaction():
        c.execute(f.read_text()); c.execute("insert into public._local_migrations (name) values (%s)", (f.name,))
    print("applied", f.name)
PY
}

start_gateway() {
  running gateway && return
  JWT_SECRET="$(secret)" DB_URL="postgres://authenticator:local-only@127.0.0.1:54322/postgres" \
    AUTH_URL=http://127.0.0.1:9999 ${STORAGE_URL:+STORAGE_URL=$STORAGE_URL} \
    nohup node "$HERE/gateway.mjs" > "$LOGS/gateway.log" 2>&1 & echo $! > "$RUN/gateway.pid"
  wait_for http://127.0.0.1:54321/health
}

write_env() {
  cat > "$HERE/.env.local" <<ENV
# Written by local/stack.sh. Local test stack only; these keys are worthless outside this machine.
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=$(mint anon)
SUPABASE_SERVICE_ROLE_KEY=$(mint service_role)
MAILBOX_URL=http://127.0.0.1:2501
SITE_URL=$SITE_URL
DB_URL=postgresql://postgres@127.0.0.1:54322/postgres
ENV
  chmod 600 "$HERE/.env.local"
}

stop_all() {
  for p in gateway auth mailbox; do running "$p" && kill "$(cat "$RUN/$p.pid")" 2>/dev/null || true; rm -f "$RUN/$p.pid"; done
  [ -s "$PGDATA/PG_VERSION" ] && as_pg "$PG_HOME/bin/pg_ctl -D $PGDATA -m fast stop" > /dev/null 2>&1 || true
}

case "${1:-start}" in
  start) start_pg; start_mailbox; start_auth; migrate; start_gateway; write_env; echo "local stack ready: $(grep SUPABASE_URL "$HERE/.env.local")";;
  stop) stop_all; echo stopped;;
  reset) stop_all; rm -rf "$PGDATA"; "$0" start;;
  migrate) migrate;;
  status) for p in mailbox auth gateway; do running "$p" && echo "$p: running" || echo "$p: stopped"; done;;
  *) echo "usage: $0 start|stop|reset|migrate|status" >&2; exit 2;;
esac
