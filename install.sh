#!/usr/bin/env bash
#
# IT Ops Center installer
#
#   ./install.sh                 interactive install, or update if .env already exists
#   ./install.sh --yes           accept all defaults without asking
#   ./install.sh --no-start      only create .env, do not build or start
#
# Defaults can be preset with environment variables:
#   HTTP_PORT, APP_TIMEZONE, DEFAULT_LANGUAGE, APP_USERNAME, APP_PASSWORD, SEED_SAMPLE_DATA
#
set -euo pipefail

cd "$(dirname "$0")"

ASSUME_YES=0
START=1

for arg in "$@"; do
  case "$arg" in
    -y|--yes) ASSUME_YES=1 ;;
    --no-start) START=0 ;;
    -h|--help) sed -n '3,12p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
info() { printf '  %s\n' "$*"; }
fail() { printf '\033[31mError:\033[0m %s\n' "$*" >&2; exit 1; }

# Interactive: explain and let the loop ask again. Unattended: stop.
retry_or_fail() {
  if [ "$ASSUME_YES" -eq 1 ] || [ ! -t 0 ]; then
    fail "$1"
  fi
  info "$1 Please try again."
}

ask() {
  # ask "Question" "default" -> prints answer
  local question="$1" default="$2" answer=""
  if [ "$ASSUME_YES" -eq 1 ] || [ ! -t 0 ]; then
    printf '%s\n' "$default"
    return
  fi
  read -r -p "  $question [$default]: " answer
  printf '%s\n' "${answer:-$default}"
}

random_secret() (
  # $1 = length. Runs in a subshell so the closed pipe from head is not treated as an error.
  set +o pipefail
  tr -dc 'A-Za-z0-9' < /dev/urandom 2>/dev/null | head -c "$1"
)

detect_timezone() {
  if command -v timedatectl >/dev/null 2>&1; then
    timedatectl show -p Timezone --value 2>/dev/null && return
  fi
  if [ -f /etc/timezone ]; then
    cat /etc/timezone && return
  fi
  echo "UTC"
}

bold "IT Ops Center installer"
echo

# ---------------------------------------------------------------- requirements

if [ "$START" -eq 1 ]; then
  command -v docker >/dev/null 2>&1 || fail "Docker is not installed. See https://docs.docker.com/engine/install/"
  docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 is not available ('docker compose')."
  docker info >/dev/null 2>&1 || fail "Cannot talk to Docker. Run as root or add your user to the 'docker' group."
fi

# ---------------------------------------------------------------- configuration

if [ -f .env ]; then
  bold "Existing .env found: updating the installation (settings and data are kept)."
else
  bold "Settings (press Enter to accept the value in brackets)"

  while true; do
    http_port=$(ask "Web port" "${HTTP_PORT:-80}")
    [[ "$http_port" =~ ^[0-9]+$ ]] && [ "$http_port" -ge 1 ] && [ "$http_port" -le 65535 ] && break
    retry_or_fail "Port must be a number between 1 and 65535."
  done

  while true; do
    timezone=$(ask "Time zone (IANA name, e.g. Europe/London)" "${APP_TIMEZONE:-$(detect_timezone)}")
    if [ "$timezone" = "UTC" ] || [ ! -d /usr/share/zoneinfo ] || [ -f "/usr/share/zoneinfo/$timezone" ]; then
      break
    fi
    retry_or_fail "'$timezone' is not a known time zone."
  done

  while true; do
    language=$(ask "Default language (en / tr)" "${DEFAULT_LANGUAGE:-en}")
    case "$language" in en|tr) break ;; esac
    retry_or_fail "Language must be 'en' or 'tr'."
  done

  while true; do
    admin_user=$(ask "Administrator username" "${APP_USERNAME:-admin}")
    [[ "$admin_user" =~ ^[A-Za-z0-9._-]{3,32}$ ]] && break
    retry_or_fail "Username: 3-32 characters; letters, digits and . _ -"
  done

  generated_password=0
  admin_password="${APP_PASSWORD:-}"
  if [ -z "$admin_password" ] && [ "$ASSUME_YES" -eq 0 ] && [ -t 0 ]; then
    while true; do
      read -r -s -p "  Administrator password, at least 8 characters (Enter = generate one): " admin_password
      echo
      [ -z "$admin_password" ] && break
      if [ "${#admin_password}" -lt 8 ]; then
        info "Too short, try again."
        continue
      fi
      read -r -s -p "  Repeat the password: " password_repeat
      echo
      [ "$admin_password" = "$password_repeat" ] && break
      info "Passwords do not match, try again."
    done
  fi
  if [ -z "$admin_password" ]; then
    admin_password=$(random_secret 16)
    generated_password=1
  fi
  [ "${#admin_password}" -ge 8 ] || fail "APP_PASSWORD must be at least 8 characters."

  samples=$(ask "Add example IT controls to start with? (y / n)" "${SEED_SAMPLE_DATA:-y}")
  case "$samples" in y|Y|yes|true) samples=true ;; *) samples=false ;; esac

  umask 077
  cat > .env <<EOF
# IT Ops Center configuration. Keep this file private (it contains passwords).
# Created by install.sh on $(date -u +%Y-%m-%dT%H:%M:%SZ)

HTTP_PORT=${http_port}
APP_TIMEZONE=${timezone}
DEFAULT_LANGUAGE=${language}

POSTGRES_DB=itops
POSTGRES_USER=itops
POSTGRES_PASSWORD=$(random_secret 32)

SECRET_KEY=$(random_secret 64)

# Used only once, to create the first administrator. Changing it later has no effect;
# you can delete the password line after your first sign-in.
APP_USERNAME=${admin_user}
APP_PASSWORD=${admin_password}

SEED_SAMPLE_DATA=${samples}
EOF
  chmod 600 .env
  echo
  info ".env created (permissions 600)."
fi

if [ "$START" -eq 0 ]; then
  echo
  if [ "${generated_password:-0}" -eq 1 ]; then
    info "Administrator: ${admin_user} / generated password: ${admin_password}"
  fi
  bold "Done. Start later with: docker compose up -d --build"
  exit 0
fi

# ---------------------------------------------------------------- build and start

echo
bold "Building and starting containers (the first build takes a few minutes)..."
docker compose up -d --build

port=$(grep -E '^HTTP_PORT=' .env | cut -d= -f2 || true)
port=${port:-80}

echo
printf '  Waiting for the application'
for _ in $(seq 1 60); do
  if docker compose exec -T backend python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)" >/dev/null 2>&1; then
    ready=1
    break
  fi
  printf '.'
  sleep 3
done
echo

if [ "${ready:-0}" -ne 1 ]; then
  fail "The application did not become ready. Check the logs: docker compose logs backend"
fi

# The first administrator now exists; do not keep its password in plain text.
if grep -qE '^APP_PASSWORD=.+' .env; then
  sed -i 's/^APP_PASSWORD=.*/APP_PASSWORD=/' .env
  info "The first administrator was created; its password was removed from .env."
fi

host=$(hostname -I 2>/dev/null | awk '{print $1}')
host=${host:-localhost}
url="http://${host}"
[ "$port" != "80" ] && url="${url}:${port}"

echo
bold "IT Ops Center Lite is running: ${url}"

if [ -n "${admin_user:-}" ]; then
  info "Sign in as: ${admin_user}"
  if [ "${generated_password:-0}" -eq 1 ]; then
    info "Generated password: ${admin_password}"
    info "Write it down now and change it after your first sign-in (menu > Change password)."
  fi
fi

echo
info "Logs:     docker compose logs -f backend"
info "Stop:     docker compose down     (never add -v: that deletes all data)"
echo
info "Need team accounts, an activity log or backup scripts? IT Ops Center Pro:"
info "https://canyelgedik.gumroad.com/l/itops-center  (your data carries over)"
