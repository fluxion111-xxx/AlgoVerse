#!/bin/sh
set -eu
config=/tmp/p2a-main-kcadm.config
trap 'rm -f /tmp/p2a-main-kcadm.config' EXIT
admin=/opt/keycloak/bin/kcadm.sh
mode=${1:-apply}
case "$mode" in apply|rollback) ;; *) exit 2 ;; esac
"$admin" config credentials --config "$config" --server http://localhost:8080 --realm master --user "$KC_BOOTSTRAP_ADMIN_USERNAME" --password "$KC_BOOTSTRAP_ADMIN_PASSWORD" >/dev/null
if [ "$mode" = apply ]; then
  "$admin" update realms/algoverse-p2a --config "$config" -s registrationAllowed=true -s internationalizationEnabled=true -s 'supportedLocales=["zh-CN","en"]' -s defaultLocale=zh-CN
else
  "$admin" update realms/algoverse-p2a --config "$config" -s registrationAllowed=false -s internationalizationEnabled=false
fi
for client in algoverse-p2a librechat-p2a; do
  id=$("$admin" get clients --config "$config" -r algoverse-p2a -q clientId="$client" --fields id --format csv --noquotes | tail -n 1 | tr -d '\r')
  test -n "$id"
  if [ "$client" = algoverse-p2a ]; then
    endpoint=http://app:3000/api/auth/backchannel-logout
  else
    endpoint=http://librechat:3090/logout
  fi
  required=true
  if [ "$mode" = rollback ]; then endpoint=; required=false; fi
  "$admin" update "clients/$id" --config "$config" -r algoverse-p2a \
    -s "attributes.\"backchannel.logout.url\"=$endpoint" \
    -s "attributes.\"backchannel.logout.session.required\"=$required"
done
echo "{\"isolatedRealmUpdated\":true,\"mode\":\"$mode\",\"accountsAndHistoryPreserved\":true}"
