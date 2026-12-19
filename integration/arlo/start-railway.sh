#!/bin/sh
set -eu

PUBLIC_PORT="${PORT:-3080}"
case "$PUBLIC_PORT" in
  ''|*[!0-9]*) PUBLIC_PORT=3080 ;;
esac

UPSTREAM_PORT=3081
if [ "$PUBLIC_PORT" = "3081" ]; then
  UPSTREAM_PORT=3082
fi

MAIN_ORIGIN="${ALGOVERSE_SITE_ORIGIN:-https://algoverse-nova67.up.railway.app}"
MAIN_ORIGIN="${MAIN_ORIGIN%/}"
ARLO_ORIGIN="${DOMAIN_CLIENT:-https://arlo-production-3d749a99.up.railway.app}"
ARLO_ORIGIN="${ARLO_ORIGIN%/}"

mkdir -p /tmp/arlo-shell /tmp/nginx/client_body /tmp/nginx/proxy /tmp/nginx/fastcgi /tmp/nginx/uwsgi /tmp/nginx/scgi
cp -R /source/shell/. /tmp/arlo-shell/

for f in /tmp/arlo-shell/*.conf /tmp/arlo-shell/*.html /tmp/arlo-shell/*.js; do
  [ -f "$f" ] || continue
  sed -i \
    -e "s@http://localhost:3000@${MAIN_ORIGIN}@g" \
    -e "s@http://localhost:3088@${ARLO_ORIGIN}@g" \
    -e "s@/usr/share/nginx/algoverse@/tmp/arlo-shell@g" \
    "$f"
done

cat > /tmp/nginx-bridge.conf <<EOF
    location = /api/auth/algoverse {
      if (\$http_x_algoverse_bridge_token = "") { return 404; }
      if (\$http_origin != "") { return 404; }
      if (\$http_sec_fetch_site != "") { return 404; }
      if (\$http_host !~* "^(arlo\\.railway\\.internal|127\\.0\\.0\\.1|localhost)(:[0-9]+)?\$") { return 404; }
      proxy_pass http://127.0.0.1:${UPSTREAM_PORT};
      proxy_http_version 1.1;
      proxy_set_header Host \$http_host;
      proxy_set_header Connection "";
      proxy_buffering off;
      proxy_cache off;
      proxy_read_timeout 120s;
    }
    location ^~ /api/auth/algoverse { return 404; }
EOF

{
  printf 'pid /tmp/nginx/nginx.pid;\n'
  sed \
    -e "s@http {@http { client_body_temp_path /tmp/nginx/client_body; proxy_temp_path /tmp/nginx/proxy; fastcgi_temp_path /tmp/nginx/fastcgi; uwsgi_temp_path /tmp/nginx/uwsgi; scgi_temp_path /tmp/nginx/scgi;@g" \
    -e "s@listen 80;@listen ${PUBLIC_PORT}; listen [::]:${PUBLIC_PORT};@g" \
    -e "s@proxy_pass http://api:3080;@proxy_pass http://127.0.0.1:${UPSTREAM_PORT};@g" \
    -e "s@/usr/share/nginx/algoverse@/tmp/arlo-shell@g" \
    -e "s@/etc/nginx/arlo-navigation-filter.conf@/tmp/arlo-shell/filter.conf@g" \
    -e "s@http://localhost:3000@${MAIN_ORIGIN}@g" \
    -e "s@location \^~ /api/auth/algoverse { return 404; }@include /tmp/nginx-bridge.conf;@g" \
    /source/nginx.conf
} > /tmp/nginx.conf

# Validate generated nginx config before starting services.
nginx -t -c /tmp/nginx.conf

# Start LibreChat API internally on 127.0.0.1:${UPSTREAM_PORT}.
HOST=127.0.0.1 PORT="${UPSTREAM_PORT}" node --require /app/algoverse-site.cjs api/server/index.js &
API_PID=$!

# Start arlo-gateway Nginx on 0.0.0.0:${PUBLIC_PORT} + [::]:${PUBLIC_PORT}.
nginx -c /tmp/nginx.conf -g 'daemon off;' &
NGINX_PID=$!

cleanup() {
  kill -TERM "$NGINX_PID" "$API_PID" 2>/dev/null || true
  wait "$NGINX_PID" 2>/dev/null || true
  wait "$API_PID" 2>/dev/null || true
}
trap cleanup INT TERM

while kill -0 "$API_PID" 2>/dev/null && kill -0 "$NGINX_PID" 2>/dev/null; do
  sleep 1
done

cleanup
exit 1
