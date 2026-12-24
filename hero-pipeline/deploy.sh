#!/usr/bin/env bash
# Deploy the call-proof hero module to the Rumble Intelligence server (Hetzner), then restart its API.
#
#   bash hero-pipeline/deploy.sh                 # code, dashboard, timer, app.py hook, restart ri-api
#   bash hero-pipeline/deploy.sh --no-restart    # without restarting the API
#   bash hero-pipeline/deploy.sh --no-timer      # install the timer but leave it as it is (first deploy: off)
#
# Secrets are not part of this: see hero-pipeline/README.md ("Server secrets") for matboss.env.
set -euo pipefail

RESTART=1; TIMER=1
for arg in "$@"; do
  case "$arg" in
    --no-restart) RESTART=0 ;;
    --no-timer) TIMER=0 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

HERE="$(cd "$(dirname "$0")" && pwd)"
# The server's address stays out of the repo: HOST=user@host (and KEY=path) in the environment, or in
# hero-pipeline/deploy.local (ignored by git), e.g.  HOST=root@203.0.113.7
if [ -f "$HERE/deploy.local" ]; then . "$HERE/deploy.local"; fi
HOST="${HOST:?set HOST=user@host, or put it in hero-pipeline/deploy.local}"
KEY="${KEY:-$HOME/.ssh/cpx02_hetzner}"
APP=/opt/rumble-intelligence
SSH=(ssh -o BatchMode=yes -o ConnectTimeout=15 -i "$KEY" "$HOST")

echo "== copy code, dashboard and timer"
tar -C "$HERE/server" --exclude=__pycache__ -czf - backend/matboss_hero frontend/matboss systemd patch_app.py \
  | "${SSH[@]}" "set -e; tmp=\$(mktemp -d); tar -xzf - -C \$tmp
      mkdir -p $APP/backend/matboss_hero $APP/frontend/matboss
      rsync -a --delete --exclude __pycache__ \$tmp/backend/matboss_hero/ $APP/backend/matboss_hero/
      rsync -a --delete \$tmp/frontend/matboss/ $APP/frontend/matboss/
      install -m 644 \$tmp/systemd/ri-matboss.service \$tmp/systemd/ri-matboss.timer /etc/systemd/system/
      $APP/venv/bin/python \$tmp/patch_app.py
      rm -rf \$tmp"

echo "== import check"
"${SSH[@]}" "cd $APP && venv/bin/python -c 'import backend.matboss_hero.routes, backend.matboss_hero.pipeline; print(\"imports ok\")'"

echo "== timer"
"${SSH[@]}" "systemctl daemon-reload"
if [[ $TIMER == 1 ]]; then
  "${SSH[@]}" "systemctl enable --now ri-matboss.timer >/dev/null && systemctl list-timers ri-matboss.timer --no-pager | head -2"
else
  echo "timer left as it is: $("${SSH[@]}" "systemctl is-enabled ri-matboss.timer 2>/dev/null || true")"
fi

if [[ $RESTART == 1 ]]; then
  echo "== restart ri-api"
  "${SSH[@]}" "systemctl restart ri-api; for i in \$(seq 1 30); do code=\$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8099/matboss || true); [ \"\$code\" = 200 ] && break; sleep 1; done; echo \"GET /matboss -> \$code\"; curl -s -o /dev/null -w 'GET /api/matboss/status -> %{http_code}\n' http://127.0.0.1:8099/api/matboss/status"
fi
