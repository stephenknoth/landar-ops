#!/usr/bin/env bash
# Run on the GitHub-hosted runner after pushing the image.
set -Eeuo pipefail

for name in GCP_PROJECT_ID GCP_VM_NAME GCP_VM_ZONE LANDAR_IMAGE GITHUB_SHA GITHUB_RUN_ID GITHUB_RUN_ATTEMPT; do
    if [[ -z "${!name:-}" ]]; then
        echo "Missing deployment setting: $name" >&2
        exit 1
    fi
done
if [[ ! "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ || ! "$GITHUB_RUN_ID" =~ ^[0-9]+$ || ! "$GITHUB_RUN_ATTEMPT" =~ ^[0-9]+$ ]]; then
    echo "Invalid GitHub release identifiers." >&2
    exit 1
fi
if [[ ! "$LANDAR_IMAGE" =~ ^[a-z0-9.-]+-docker\.pkg\.dev/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]]; then
    echo "LANDAR_IMAGE must be an Artifact Registry image pinned by SHA-256 digest." >&2
    exit 1
fi

repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
upload_dir="/tmp/landar-release-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
release_dir="/opt/landar/releases/${GITHUB_SHA}-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
vm_target="landar-deploy@${GCP_VM_NAME}"
archive=$(mktemp "${RUNNER_TEMP:-/tmp}/landar-release.XXXXXXXX")
trap 'rm -f -- "$archive"' EXIT
# Only these two code files reach the server. Never upload the working tree.
COPYFILE_DISABLE=1 tar -C "$repo_dir" -cf "$archive" compose.yaml deploy/release.sh

gcloud compute ssh "$vm_target" --project "$GCP_PROJECT_ID" --zone "$GCP_VM_ZONE" \
    --tunnel-through-iap --ssh-key-expire-after=10m --quiet --command "mkdir -m 700 '$upload_dir'"
gcloud compute scp "$archive" "${vm_target}:${upload_dir}/release.tar" \
    --project "$GCP_PROJECT_ID" --zone "$GCP_VM_ZONE" --tunnel-through-iap --ssh-key-expire-after=10m --quiet
gcloud compute ssh "$vm_target" --project "$GCP_PROJECT_ID" --zone "$GCP_VM_ZONE" \
    --tunnel-through-iap --ssh-key-expire-after=10m --quiet --command "
        set -eu
        sudo -n install -d -m 755 '$release_dir'
        sudo -n tar --no-same-owner -xf '$upload_dir/release.tar' -C '$release_dir'
        sudo -n bash '$release_dir/deploy/release.sh' '$LANDAR_IMAGE'
        sudo -n ln -sfn '$release_dir' /opt/landar/current
        rm -- '$upload_dir/release.tar'
        rmdir -- '$upload_dir'
    "
