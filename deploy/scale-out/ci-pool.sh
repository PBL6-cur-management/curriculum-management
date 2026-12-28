#!/usr/bin/env bash
# CD: keep every instance-pool VM on the release VM1 serves.
# Auto-detects VM1's private IP; exits 0 cleanly when scale-out is toggled OFF (no pool VMs found).
set -euo pipefail

PHASE="$1"; HOST="$2"; SHA="$3"
TAG="${SHA:0:7}-pool"
SUBNET="${POOL_SUBNET:-10.0.1}"

KEY_OPT=(); [[ -n "${SSH_KEY:-}" ]] && KEY_OPT=(-i "$SSH_KEY")
POOL_SSH=("${KEY_OPT[@]}" -o ServerAliveInterval=30 -o ConnectTimeout=15
  -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="$HOME/.ssh/pool_known_hosts"
  -o "ProxyCommand=ssh ${SSH_KEY:+-i $SSH_KEY} -o ServerAliveInterval=30 -W %h:%p ubuntu@$HOST")

VM1_PRIVATE_IP="${VM1_PRIVATE_IP:-$(ssh "${KEY_OPT[@]}" "ubuntu@$HOST" "hostname -I | awk '{print \$1}'")}"

found="$(ssh "${KEY_OPT[@]}" "ubuntu@$HOST" "if [ ! -d /srv/ctdt/scale-out ]; then exit 0; fi
  for i in \$(seq 2 254); do ip=$SUBNET.\$i; [ \$ip = $VM1_PRIVATE_IP ] && continue
  (curl -fs -m 2 -o /dev/null http://\$ip:8080/api/health && echo \$ip) & done; wait")"
mapfile -t IPS < <(printf '%s\n' "$found" | grep -v '^$' | sort)
if [[ ${#IPS[@]} -eq 0 ]]; then echo "No pool VM answers on :8080 (scale-out off or no pool), skipping."; exit 0; fi
echo "Pool VMs: ${IPS[*]} -> $TAG ($PHASE)"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT

run_pool() {
  local ip="$1" cmd="$2" out pid
  out="$WORK/out-$ip-$RANDOM"
  ssh "${POOL_SSH[@]}" "ubuntu@$ip" "$cmd
    echo __CI_POOL_DONE__" </dev/null > "$out" 2>&1 &
  pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    if grep -q '^__CI_POOL_DONE__' "$out" 2>/dev/null; then
      sleep 1; kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null; break
    fi
    sleep 2
  done
  wait "$pid" 2>/dev/null || true
  if ! grep -q '^__CI_POOL_DONE__' "$out"; then
    echo "=== ERROR on pool VM $ip ===" >&2
    cat "$out" >&2
    return 1
  fi
  grep -v '^__CI_POOL_DONE__' "$out" | tail -5 || true
}

for ip in "${IPS[@]}"; do
  case "$PHASE" in
    build)
      git archive --format=tar.gz -o "$WORK/release.tgz" "$SHA"
      scp -q "${POOL_SSH[@]}" "$WORK/release.tgz" "ubuntu@$ip:/tmp/$TAG.tgz"
      run_pool "$ip" "set -e
        d=/srv/ctdt/releases/$TAG; sudo rm -rf \$d && sudo mkdir -p \$d && sudo tar -xzf /tmp/$TAG.tgz -C \$d && rm -f /tmp/$TAG.tgz
        sudo chown -R ubuntu:ubuntu \$d 2>/dev/null || true
        cd \$d/deploy/scale-out
        sudo RELEASE_TAG=$TAG docker compose -f compose.vm2.yaml --env-file /srv/ctdt/demo.env build -q"
      echo "$ip built";;
    switch)
      run_pool "$ip" "set -e
        sudo chmod 755 /srv /srv/ctdt 2>/dev/null || true
        sudo sed -i '/^RELEASE_TAG=/d' /srv/ctdt/demo.env 2>/dev/null || true
        echo \"RELEASE_TAG=$TAG\" | sudo tee -a /srv/ctdt/demo.env >/dev/null
        cd /srv/ctdt/releases/$TAG/deploy/scale-out
        sudo RELEASE_TAG=$TAG docker compose -f compose.vm2.yaml --env-file /srv/ctdt/demo.env up -d --no-build --wait
        for attempt in \$(seq 1 12); do
          curl -fsS -m 5 -o /dev/null http://127.0.0.1:8080/api/health && break || sleep 2
        done
        curl -fsS -m 5 -o /dev/null http://127.0.0.1:8080/api/health
        ls -1dt /srv/ctdt/releases/* | tail -n +3 | xargs -r sudo rm -rf
        sudo docker image prune -f >/dev/null"
      echo "$ip on $TAG";;
    *) echo "unknown phase $PHASE" >&2; exit 2;;
  esac
done
