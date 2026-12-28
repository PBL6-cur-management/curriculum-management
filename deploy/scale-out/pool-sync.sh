#!/usr/bin/env bash
# Pool VM boot sync: never serve the load balancer with a release other than the one VM1 runs.
# Reads VM1_PRIVATE_IP from /srv/ctdt/demo.env (no hardcoded private IP).
set -uo pipefail

ENV_FILE=/srv/ctdt/demo.env
VM1_PRIVATE_IP="${VM1_PRIVATE_IP:-$(grep -E '^VM1_PRIVATE_IP=' "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2 || true)}"
SUBNET="${POOL_SUBNET_CIDR:-10.0.1.0/24}"
MNT=/mnt/ctdt-release
RULE=(PREROUTING -s "$SUBNET" -p tcp --dport 8080 -j DROP)

gate_on() { iptables -t raw -C "${RULE[@]}" 2>/dev/null || iptables -t raw -I "${RULE[@]}"; }
gate_off() { while iptables -t raw -D "${RULE[@]}" 2>/dev/null; do :; done; }
healthy() { curl -fsS -m 5 -o /dev/null http://127.0.0.1:8080/api/health; }
log() { echo "ctdt-pool-sync: $*"; logger -t ctdt-pool-sync "$*" 2>/dev/null || true; }

if [[ "${1:-}" == gate ]]; then gate_on; exit 0; fi

gate_on
[[ -n "$VM1_PRIVATE_IP" ]] || { log "VM1_PRIVATE_IP not set in $ENV_FILE"; exit 1; }

for attempt in $(seq 1 60); do
  mkdir -p "$MNT" /srv/ctdt/files
  if ! mountpoint -q /srv/ctdt/files; then
    mount -t nfs4 -o rw,soft,timeo=50 "$VM1_PRIVATE_IP:/srv/ctdt/files" /srv/ctdt/files 2>/dev/null || true
  fi
  if ! mountpoint -q "$MNT" && ! mount -t nfs4 -o ro,soft,timeo=50 "$VM1_PRIVATE_IP:/srv/ctdt/release-export" "$MNT"; then
    log "attempt $attempt: NFS not ready"; sleep 10; continue
  fi
  sha="$(cat "$MNT/current.sha" 2>/dev/null)"
  if [[ ! "$sha" =~ ^[0-9a-f]{40}$ || ! -f "$MNT/release-$sha.tgz" ]]; then
    log "attempt $attempt: no release published"; sleep 10; continue
  fi
  tag="${sha:0:7}-pool"
  current="$(grep -E '^RELEASE_TAG=' "$ENV_FILE" | tail -1 | cut -d= -f2)"
  dir="/srv/ctdt/releases/$tag"
  if [[ "$current" != "$tag" || ! -d "$dir" ]] || ! healthy; then
    log "attempt $attempt: ${current:-none} -> $tag"
    rm -rf "$dir.tmp" && mkdir -p "$dir.tmp" && tar -xzf "$MNT/release-$sha.tgz" -C "$dir.tmp" \
      && rm -rf "$dir" && mv "$dir.tmp" "$dir" || { log "extract failed"; sleep 10; continue; }
    sed -i '/^RELEASE_TAG=/d' "$ENV_FILE" && echo "RELEASE_TAG=$tag" >> "$ENV_FILE"
    chmod 755 /srv /srv/ctdt 2>/dev/null || true
    # Fast path: if matching images are already loaded locally (baked into custom image), skip rebuild.
    if docker image inspect "ctdt/backend:$tag" >/dev/null 2>&1 && docker image inspect "ctdt/frontend:$tag" >/dev/null 2>&1; then
      (cd "$dir/deploy/scale-out" && RELEASE_TAG="$tag" docker compose -f compose.vm2.yaml --env-file "$ENV_FILE" up -d --no-build --wait) \
        || { log "compose up failed"; sleep 10; continue; }
    else
      (cd "$dir/deploy/scale-out" && RELEASE_TAG="$tag" docker compose -f compose.vm2.yaml --env-file "$ENV_FILE" up -d --build --wait) \
        || { log "compose build failed"; sleep 10; continue; }
    fi
  fi
  if healthy; then
    for f in ctdt-pool-gate.service ctdt-pool-sync.service; do
      cmp -s "$dir/deploy/scale-out/$f" "/etc/systemd/system/$f" || install -m644 "$dir/deploy/scale-out/$f" /etc/systemd/system/
    done
    cmp -s "$dir/deploy/scale-out/pool-sync.sh" /usr/local/sbin/ctdt-pool-sync \
      || install -m755 "$dir/deploy/scale-out/pool-sync.sh" /usr/local/sbin/ctdt-pool-sync
    systemctl daemon-reload || true
    gate_off
    ls -1dt /srv/ctdt/releases/* 2>/dev/null | tail -n +3 | xargs -r rm -rf
    log "serving $tag"
    exit 0
  fi
  log "attempt $attempt: not healthy yet"; sleep 10
done
log "gave up; :8080 stays closed to the load balancer"
exit 1
