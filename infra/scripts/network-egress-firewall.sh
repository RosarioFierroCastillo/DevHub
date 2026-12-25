#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Cortafuegos de salida para el servicio network-tools (F3-01 a F3-04).
# Segunda barrera, independiente del programa: solo permite DNS al servidor elegido
# y TCP 80/443 hacia internet; bloquea redes internas, metadatos de nube y el propio VPS.
#
# Uso (como root, en el VPS, en cada arranque y después de reiniciar Docker):
#   NETWORK_DNS_SERVERS=1.1.1.1,9.9.9.9 infra/scripts/network-egress-firewall.sh apply
#   infra/scripts/network-egress-firewall.sh check
#   infra/scripts/network-egress-firewall.sh remove
# ==============================================================================

BRIDGE=br-nettools
CHAIN=NETTOOLS-EGRESS
BLOCKED=(0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24
  192.0.2.0/24 192.31.196.0/24 192.52.193.0/24 192.88.99.0/24 192.168.0.0/16 192.175.48.0/24
  198.18.0.0/15 198.51.100.0/24 203.0.113.0/24 224.0.0.0/4 240.0.0.0/4 168.63.129.16/32)

detach() {
  while iptables -C DOCKER-USER -i "$BRIDGE" -j "$CHAIN" 2>/dev/null; do iptables -D DOCKER-USER -i "$BRIDGE" -j "$CHAIN"; done
  while iptables -C INPUT -i "$BRIDGE" -j DROP 2>/dev/null; do iptables -D INPUT -i "$BRIDGE" -j DROP; done
}

case "${1:-}" in
  apply)
    IFS=',' read -r -a dns <<<"${NETWORK_DNS_SERVERS:?NETWORK_DNS_SERVERS required}"
    # Primero se cierra todo: si algo falla a la mitad, el servicio queda sin salida
    iptables -N "$CHAIN" 2>/dev/null || true
    iptables -F "$CHAIN"
    iptables -A "$CHAIN" -j DROP
    detach
    iptables -I DOCKER-USER 1 -i "$BRIDGE" -j "$CHAIN"
    iptables -I INPUT 1 -i "$BRIDGE" -j DROP
    n=1
    allow() { iptables -I "$CHAIN" "$n" "$@"; n=$((n + 1)); }
    allow -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
    for server in "${dns[@]}"; do
      server="${server// /}"
      allow -d "$server" -p udp --dport 53 -j RETURN
      allow -d "$server" -p tcp --dport 53 -j RETURN
    done
    for net in "${BLOCKED[@]}"; do allow -d "$net" -j DROP; done
    allow -p tcp -m multiport --dports 80,443 -j RETURN
    echo "Cortafuegos de network-tools instalado."
    ;;
  check)
    iptables -C DOCKER-USER -i "$BRIDGE" -j "$CHAIN" && iptables -C INPUT -i "$BRIDGE" -j DROP \
      && iptables -C "$CHAIN" -d 169.254.0.0/16 -j DROP && iptables -C "$CHAIN" -j DROP \
      || { echo "Falta el cortafuegos de network-tools: ejecuta este script con 'apply'." >&2; exit 1; }
    echo "Cortafuegos de network-tools presente."
    ;;
  remove)
    detach
    iptables -F "$CHAIN"
    iptables -X "$CHAIN"
    ;;
  *)
    echo "Uso: $0 apply|check|remove" >&2
    exit 2
    ;;
esac
