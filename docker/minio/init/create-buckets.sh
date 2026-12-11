#!/bin/sh
set -eu

until mc alias set local http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"; do
  echo "waiting for minio"
  sleep 2
done

mc mb --ignore-existing local/staging
mc mb --ignore-existing local/evidence
mc anonymous set none local/staging
mc anonymous set none local/evidence

echo "private buckets staging and evidence are ready"
