#!/usr/bin/env bash
# Baby Feed Care on a Raspberry Pi 400 (Raspberry Pi OS / Debian) at http://babycare.local
#
#   sudo ./babycare-rpi.sh install     copy the app to /opt/babycare and start it at boot
#   sudo ./babycare-rpi.sh update      copy a newer index.html, keep the services
#   sudo ./babycare-rpi.sh uninstall   stop and remove the app (accounts are kept)
#   sudo ./babycare-rpi.sh purge       uninstall and also delete the accounts and their data
#        ./babycare-rpi.sh status      show the services and the address
#        ./babycare-rpi.sh run         run in the foreground from this folder (Ctrl+C to stop)
#   sudo ./babycare-rpi.sh duckdns NAME TOKEN   https with a certificate every phone trusts
#                                     (NAME.duckdns.org + Let's Encrypt; nothing to install)
#   sudo ./babycare-rpi.sh duckdns off          back to the local certificate only
#
# Options (environment variables):
#   BABYCARE_NAME=babycare   mDNS name, without .local
#   BABYCARE_PORT=80         web port
#   BABYCARE_HTTPS_PORT=443  secure web port (0 = none); phones install /ca.crt once
#
# How the name works: avahi-daemon (already on Raspberry Pi OS) announces the Pi as
# <hostname>.local. An extra service runs "avahi-publish -a -R babycare.local <ip>"
# so the Pi also answers to babycare.local without changing its hostname, and
# publishes again when the IP address changes (DHCP, Wi-Fi <-> Ethernet).

set -euo pipefail

NAME="${BABYCARE_NAME:-babycare}"
PORT="${BABYCARE_PORT:-80}"
HTTPS_PORT="${BABYCARE_HTTPS_PORT:-443}"
PREFIX=/opt/babycare
# Accounts and synced logs; systemd creates it for the service (StateDirectory)
DATA_DIR=/var/lib/babycare
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WEB_UNIT=/etc/systemd/system/babycare-web.service
MDNS_UNIT=/etc/systemd/system/babycare-mdns.service

say()  { printf '\033[1;35m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!!\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31mxx\033[0m %s\n' "$*" >&2; exit 1; }

need_root() {
    [ "$(id -u)" -eq 0 ] || die "Run with sudo: sudo $0 $1"
}

lan_ip() {
    # Address of the interface that holds the default route
    ip -4 route get 192.0.2.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit }}'
}

copy_app() {
    [ -f "$SRC_DIR/index.html" ] || die "index.html not found in $SRC_DIR"
    install -d -m 755 "$PREFIX" "$PREFIX/css" "$PREFIX/js" "$PREFIX/icons" "$PREFIX/server" "$PREFIX/fonts"
    # Static web app files (no build step)
    install -m 644 "$SRC_DIR/index.html" "$SRC_DIR/sw.js" "$SRC_DIR/manifest.json" "$PREFIX/"
    install -m 644 "$SRC_DIR"/css/* "$PREFIX/css/"
    install -m 644 "$SRC_DIR"/js/* "$PREFIX/js/"
    install -m 644 "$SRC_DIR"/icons/* "$PREFIX/icons/"
    rm -f "$PREFIX/js/manifest.js" "$PREFIX/manifest.webmanifest"
    install -m 644 "$SRC_DIR"/fonts/* "$PREFIX/fonts/"
    install -m 755 "$SRC_DIR/server/babycare_server.py" "$PREFIX/server/"
    install -m 644 "$SRC_DIR/server/accounts.py" "$SRC_DIR/server/certs.py" "$SRC_DIR/server/push.py" \
        "$SRC_DIR/server/publiccert.py" "$PREFIX/server/"
    install -m 755 "$SRC_DIR/scripts/rpi/babycare-mdns.sh" "$PREFIX/server/"
}

cmd_install() {
    need_root install
    say "Installing packages (python3, avahi)"
    apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 python3-cryptography avahi-daemon avahi-utils libnss-mdns >/dev/null

    say "Copying the app to $PREFIX"
    copy_app

    say "Creating the services"
    cat >"$WEB_UNIT" <<EOF
[Unit]
Description=Baby Feed Care web app (http://$NAME.local)
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/python3 $PREFIX/server/babycare_server.py --root $PREFIX --port $PORT --fallback-port 0 --name $NAME --no-mdns --data $DATA_DIR --https-port $HTTPS_PORT
Restart=always
StateDirectory=babycare
StateDirectoryMode=0700
RestartSec=3
DynamicUser=yes
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes

[Install]
WantedBy=multi-user.target
EOF

    cat >"$MDNS_UNIT" <<EOF
[Unit]
Description=Baby Feed Care mDNS name ($NAME.local)
After=avahi-daemon.service network-online.target
Requires=avahi-daemon.service
Wants=network-online.target

[Service]
Environment=BABYCARE_NAME=$NAME
ExecStart=$PREFIX/server/babycare-mdns.sh
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

    if [ "$PORT" = "80" ] && ss -ltnH 'sport = :80' 2>/dev/null | grep -q .; then
        if ! systemctl is-active --quiet babycare-web; then
            warn "Something already listens on port 80 (apache2? nginx? lighttpd?)."
            warn "Stop it, or install with another port: sudo BABYCARE_PORT=8080 $0 install"
        fi
    fi

    systemctl daemon-reload
    systemctl enable --now avahi-daemon >/dev/null 2>&1 || true
    systemctl enable babycare-web babycare-mdns >/dev/null
    systemctl restart babycare-web babycare-mdns

    if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q 'Status: active'; then
        say "Opening the firewall (ufw): TCP $PORT $HTTPS_PORT, UDP 5353"
        ufw allow "$PORT/tcp" >/dev/null
        [ "$HTTPS_PORT" = "0" ] || ufw allow "$HTTPS_PORT/tcp" >/dev/null
        ufw allow 5353/udp >/dev/null
    fi

    sleep 2
    cmd_status
}

cmd_update() {
    need_root update
    [ -d "$PREFIX" ] || die "Not installed yet: sudo $0 install"
    say "Updating the files in $PREFIX"
    copy_app
    if ! grep -q StateDirectory "$WEB_UNIT" 2>/dev/null; then
        die "This install is older than the accounts: run  sudo $0 install  (the data is kept)"
    fi
    systemctl restart babycare-web babycare-mdns
    say "Done. Reload the page on the phone."
}

cmd_duckdns() {
    need_root duckdns
    [ -d "$PREFIX" ] || die "Not installed yet: sudo $0 install"
    # With DynamicUser the real folder is /var/lib/private/babycare
    local data="$DATA_DIR"
    [ -d /var/lib/private/babycare ] && data=/var/lib/private/babycare
    if [ "${1:-}" = "off" ]; then
        python3 "$PREFIX/server/babycare_server.py" --root "$PREFIX" --data "$data" --duckdns-off --setup-only
    else
        [ -n "${1:-}" ] && [ -n "${2:-}" ] || die "Usage: sudo $0 duckdns NAME TOKEN  (from duckdns.org)"
        echo "Let's Encrypt gives the certificate under its subscriber agreement:"
        echo "    https://letsencrypt.org/repository/"
        local answer=""
        read -r -p "Do you accept it? [y/N] " answer
        case "$answer" in
            y|Y|yes|s|S|sim) ;;
            *) die "Not accepted: nothing changed." ;;
        esac
        python3 "$PREFIX/server/babycare_server.py" --root "$PREFIX" --data "$data" --duckdns "$1" \
            --duckdns-token "$2" --accept-letsencrypt-terms --setup-only
    fi
    systemctl restart babycare-web
    say "Restarted. The certificate takes about a minute: journalctl -u babycare-web -f"
}

cmd_uninstall() {
    need_root uninstall
    say "Removing Baby Feed Care"
    systemctl disable --now babycare-web babycare-mdns >/dev/null 2>&1 || true
    rm -f "$WEB_UNIT" "$MDNS_UNIT"
    systemctl daemon-reload
    rm -rf "$PREFIX"
    say "Removed. The accounts are kept in $DATA_DIR (sudo $0 purge deletes them)."
}

cmd_purge() {
    need_root purge
    cmd_uninstall
    # With DynamicUser the real folder is /var/lib/private/babycare
    rm -rf "$DATA_DIR" /var/lib/private/babycare
    say "Accounts and data deleted."
}

cmd_status() {
    local ip suffix=""
    ip="$(lan_ip || true)"
    [ "$PORT" = "80" ] || suffix=":$PORT"
    systemctl --no-pager --lines=0 status babycare-web babycare-mdns 2>/dev/null | grep -E '●|Active:' || true
    echo
    say "Open on the phone:  http://$NAME.local$suffix"
    [ -n "$ip" ] && say "or by IP address:   http://$ip$suffix"
    if [ "$HTTPS_PORT" != "0" ]; then
        local hsuffix=""
        [ "$HTTPS_PORT" = "443" ] || hsuffix=":$HTTPS_PORT"
        say "Secure page:        https://$NAME.local$hsuffix  (keeps the screen on)"
        say "Certificate:        http://$NAME.local$suffix/ca.crt  (install once on each phone)"
    fi
    if command -v avahi-resolve >/dev/null 2>&1; then
        avahi-resolve -4 -n "$NAME.local" 2>/dev/null | sed 's/^/    mDNS check: /' || warn "$NAME.local does not resolve yet"
    fi
}

cmd_run() {
    command -v python3 >/dev/null || die "python3 is missing: sudo apt install python3"
    if command -v avahi-publish >/dev/null 2>&1; then
        BABYCARE_NAME="$NAME" bash "$SRC_DIR/scripts/rpi/babycare-mdns.sh" &
        RUN_PUBLISHER=$!
        trap 'kill "$RUN_PUBLISHER" 2>/dev/null || true' EXIT
    else
        warn "avahi-utils is missing (sudo apt install avahi-utils): $NAME.local will not resolve."
    fi
    local port="$PORT" https="$HTTPS_PORT"
    if [ "$(id -u)" -ne 0 ]; then
        if [ "$port" -lt 1024 ]; then
            warn "Port $port needs root; using 8080 (or run with sudo)."
            port=8080
        fi
        if [ "$https" != "0" ] && [ "$https" -lt 1024 ]; then
            https=8443
        fi
    fi
    local args=(--root "$SRC_DIR" --port "$port" --https-port "$https" --name "$NAME" --no-mdns)
    python3 "$SRC_DIR/server/babycare_server.py" "${args[@]}" --data "$SRC_DIR/data"
}

case "${1:-}" in
    install)   cmd_install ;;
    update)    cmd_update ;;
    uninstall) cmd_uninstall ;;
    purge)     cmd_purge ;;
    status)    cmd_status ;;
    run)       cmd_run ;;
    duckdns)   shift; cmd_duckdns "$@" ;;
    *)
        sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'
        exit 1
        ;;
esac
