#!/usr/bin/env bash
# Run on the VM. Replacing the image never replaces the database directory.
set -Eeuo pipefail
umask 077

if [[ $# -ne 1 || ! "$1" =~ ^[a-z0-9.-]+-docker\.pkg\.dev/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]]; then
    echo "Usage: $0 REGION-docker.pkg.dev/PROJECT/REPOSITORY/IMAGE@sha256:DIGEST" >&2
    exit 2
fi
if [[ ${EUID} -ne 0 ]]; then
    exec sudo -n -- "$0" "$@"
fi

release_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
export LANDAR_IMAGE="$1"
data_dir=${LANDAR_DATA_DIR:-/var/lib/landar}
backup_dir=${LANDAR_BACKUP_DIR:-/var/backups/landar}
database_file="${data_dir}/landar.sqlite3"
backup_file="${backup_dir}/landar-$(date -u +%Y%m%dT%H%M%SZ)-$$.db"
env_file=${LANDAR_ENV_FILE:-/etc/landar/landar.env}

exec 9>"${LANDAR_LOCK_FILE:-/run/lock/landar-deploy.lock}"
if ! flock -n 9; then
    echo "Another landar deployment is already running." >&2
    exit 1
fi
if [[ ! -f "$env_file" ]]; then
    echo "Production environment file is missing: $env_file" >&2
    exit 1
fi

compose() {
    docker compose --project-name landar --file "$release_dir/compose.yaml" "$@"
}
compose config --quiet
previous_container=$(compose ps --all --quiet web)
previous_image=
if [[ -n "$previous_container" ]]; then
    previous_image=$(docker inspect --format '{{.Image}}' "$previous_container")
fi
# Download before backing up or stopping anything. A failed pull leaves the app running.
docker pull "$LANDAR_IMAGE"

mkdir -p "$data_dir" "$backup_dir"
chown 10001:10001 "$data_dir"
chmod 750 "$data_dir" "$backup_dir"
if [[ -f "$database_file" ]]; then
    chown 10001:10001 "$database_file"
    chmod 600 "$database_file"
    sqlite3 "$database_file" ".backup '${backup_file}'"
    chmod 600 "$backup_file"
    echo "Database backup created: $backup_file"
fi

if compose up --detach --no-build --pull never --wait --wait-timeout 60 web \
    && curl --fail --silent --show-error --connect-timeout 2 --max-time 10 \
        --output /dev/null http://127.0.0.1:8002/; then
    # Persist the exact image for manual restarts from this release directory.
    printf 'LANDAR_IMAGE=%s\n' "$LANDAR_IMAGE" > "$release_dir/.env"
    echo "Deployment completed: $LANDAR_IMAGE"
    exit 0
fi

echo "Deployment failed. Container logs follow." >&2
compose logs --tail 100 web >&2 || true
if [[ -n "$previous_image" ]]; then
    echo "Restoring the previous application image." >&2
    if docker tag "$previous_image" landar-app:rollback \
        && LANDAR_IMAGE=landar-app:rollback compose up --detach --no-build --pull never \
            --force-recreate --wait --wait-timeout 60 web; then
        echo "Previous application image restored." >&2
    else
        echo "Automatic image rollback failed; manual recovery is required." >&2
    fi
fi
echo "Database migrations are not reversed. If created, the backup is: $backup_file" >&2
exit 1
