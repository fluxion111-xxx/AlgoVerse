#!/bin/sh
# Close only the synthetic probe account's Keycloak sessions, via native admin API.
set -eu
umask 077
admin=/opt/keycloak/bin/kcadm.sh
config=/tmp/algoverse-so-probe-kcadm.config
trap 'rm -f /tmp/algoverse-so-probe-kcadm.config' EXIT
"$admin" config credentials --config "$config" --server http://localhost:8080/sso --realm master \
  --user "$KC_BOOTSTRAP_ADMIN_USERNAME" --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null 2>&1
id=$("$admin" get users --config "$config" -r algoverse-so -q username=so-bootstrap --fields id --format csv --noquotes | tail -n 1 | tr -d '\r')
case "$id" in ''|*[!a-f0-9-]*) exit 2 ;; esac
"$admin" create "users/$id/logout" --config "$config" -r algoverse-so >/dev/null
echo '{"syntheticProbeSessionsClosed":true,"realm":"algoverse-so","account":"so-bootstrap"}'
