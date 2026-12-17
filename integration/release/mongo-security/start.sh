#!/bin/sh
set -eu

if [ ! -f /data/db/.algoverse-auth-v1 ]; then
  for file in WiredTiger journal local.0 storage.bson; do
    if [ -e "/data/db/$file" ]; then
      echo 'MongoDB volume already contains data. An approved authentication migration is required.' >&2
      exit 78
    fi
  done
fi

exec /usr/local/bin/docker-entrypoint.sh mongod --auth
