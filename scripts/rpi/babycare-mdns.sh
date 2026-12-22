#!/usr/bin/env bash
# Keeps "<name>.local" pointing at this Pi through avahi, following IP address changes.
# Started by babycare-mdns.service (or by "babycare-rpi.sh run").

set -u

NAME="${BABYCARE_NAME:-babycare}"
CHECK_S=20
pid=""
current=""

lan_ip() {
    ip -4 route get 192.0.2.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit }}'
}

stop_publisher() {
    if [ -n "$pid" ]; then
        kill "$pid" 2>/dev/null
        wait "$pid" 2>/dev/null
        pid=""
    fi
}

trap 'stop_publisher; exit 0' INT TERM

while true; do
    address="$(lan_ip)"
    # Restart when the address changed or avahi-publish died (avahi restart, name clash)
    if [ "$address" != "$current" ] || { [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; }; then
        stop_publisher
        current="$address"
        if [ -n "$address" ]; then
            echo "Publishing $NAME.local -> $address"
            avahi-publish -a -R "$NAME.local" "$address" &
            pid=$!
        else
            echo "No network address yet, waiting..."
        fi
    fi
    sleep "$CHECK_S" &
    wait $!
done
