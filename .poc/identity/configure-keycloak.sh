#!/bin/sh
# Runs inside the NEW Keycloak container, never against the existing chat stack.
set -eu
kc=/opt/keycloak/bin/kcadm.sh
config=/tmp/p2a-kcadm.json
trap 'rm -f "$config"' EXIT
"$kc" config credentials --config "$config" --server http://localhost:8080 --realm master --user "$KC_BOOTSTRAP_ADMIN_USERNAME" --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null
"$kc" update realms/algoverse-p2a --config "$config" -s loginTheme=p2a -s displayName='统一身份验证'
echo 'P2-A native Keycloak login theme configured.'
