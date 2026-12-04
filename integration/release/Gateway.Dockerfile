FROM docker.io/library/nginx@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3
COPY integration/release/gateway.sh /bootstrap.sh
COPY integration/arlo/nginx.conf /source/nginx.conf
COPY integration/arlo/shell /source/shell
COPY integration/arlo/arlo.css /usr/share/nginx/html/arlo.css
ENTRYPOINT ["sh", "/bootstrap.sh"]
