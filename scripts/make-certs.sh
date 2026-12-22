#!/usr/bin/env bash
# Makes the HTTPS certificates for Baby Feed Care with openssl (no Python, no Node packages).
# Phones keep the screen on only on https pages; they trust these after installing ca.crt once.
#
#   bash scripts/make-certs.sh <folder> [name] [ip ...]
#   bash scripts/make-certs.sh ./data/tls babycare 192.168.1.179
#
# Creates in <folder>:
#   ca.crt / ca.key           the home network's authority (10 years; keep it, phones trust it)
#   server.crt / server.key   for https://<name>.local, localhost and the IPs (397 days)
# Run it again to renew the server certificate; the authority is kept.
# openssl comes with Raspberry Pi OS, Linux, macOS and Git for Windows (Git Bash).

set -euo pipefail

DIR="${1:?usage: make-certs.sh <folder> [name] [ip ...]}"
NAME="${2:-babycare}"
shift $(( $# >= 2 ? 2 : 1 ))
IPS=("$@")

command -v openssl >/dev/null || { echo "openssl is missing" >&2; exit 1; }
mkdir -p "$DIR"
cd "$DIR"
umask 077
# Git Bash would turn "/CN=..." into a Windows path
export MSYS_NO_PATHCONV=1

if [ ! -f ca.key ] || [ ! -f ca.crt ]; then
    echo "Creating the authority (install ca.crt once on each phone)"
    openssl req -x509 -new -nodes -newkey rsa:2048 -sha256 -days 3650 \
        -keyout ca.key -out ca.crt \
        -subj "/CN=Baby Feed Care local CA/O=Baby Feed Care" \
        -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
        -addext "keyUsage=critical,keyCertSign,cRLSign,digitalSignature" \
        -addext "subjectKeyIdentifier=hash" 2>/dev/null
fi

ALT="DNS:${NAME}.local,DNS:localhost,IP:127.0.0.1"
for ip in "${IPS[@]}"; do
    ALT="$ALT,IP:$ip"
done

cat > server.ext <<EOF
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=$ALT
authorityKeyIdentifier=keyid
EOF

openssl req -new -nodes -newkey rsa:2048 -sha256 -keyout server.key -out server.csr -subj "/CN=${NAME}.local" 2>/dev/null
# 397 days: iPhones refuse server certificates longer than 825 days
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 397 -sha256 \
    -extfile server.ext -out server.leaf.crt 2>/dev/null
cat server.leaf.crt ca.crt > server.crt
rm -f server.csr server.ext server.leaf.crt ca.srl
chmod 644 ca.crt server.crt

echo "Done in $(pwd):"
openssl x509 -in server.crt -noout -subject -enddate
openssl x509 -in server.crt -noout -ext subjectAltName 2>/dev/null | tail -1
