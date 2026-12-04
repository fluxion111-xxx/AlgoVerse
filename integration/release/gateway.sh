#!/bin/sh
set -eu
case "$SITE_PORT:$ARLO_PORT" in *[!0-9:]*) exit 2;; esac
mkdir -p /tmp/arlo-shell
cp -R /source/shell/. /tmp/arlo-shell/
for f in /tmp/arlo-shell/*.conf /tmp/arlo-shell/*.html /tmp/arlo-shell/*.js; do
  sed -i "s@http://localhost:3000@http://localhost:$SITE_PORT@g;s@http://localhost:3088@http://localhost:$ARLO_PORT@g;s@/usr/share/nginx/algoverse@/tmp/arlo-shell@g" "$f"
done
sed -e 's@/usr/share/nginx/algoverse@/tmp/arlo-shell@g' -e 's@/etc/nginx/arlo-navigation-filter.conf@/tmp/arlo-shell/filter.conf@g' -e "s@http://localhost:3000@http://localhost:$SITE_PORT@g" /source/nginx.conf > /tmp/nginx.conf
exec nginx -c /tmp/nginx.conf -g 'daemon off;'
