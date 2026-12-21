# GitHub Actions and deployment

Adapted from `stephenknoth/finances` at commit `55ed2359870f8017384d850e5b34b7ac6f9e2043`. Lándar keeps the same release pattern and pinned GitHub Actions, with its own Compose project, container image, identity, data directory, backups, deployment lock, and host port.

## Release flow

1. Pull requests to `main` run separate Python and frontend CI jobs on GitHub-hosted Ubuntu runners. Python uses `uv`, Python 3.12, the committed lockfile, Ruff formatting/lint, mypy, and pytest. Frontend uses Node 22, `npm ci`, ESLint, TypeScript, Vitest, and the Vite build. Deployment scripts receive Bash syntax checks.
2. Every push to `main` reruns the same checks. The Release workflow can also be dispatched manually against `main`.
3. Deployment only runs after successful checks when the repository variable `DEPLOY_ENABLED` is exactly `true` and the ref is `main`. Deployment uses the GitHub `production` environment.
4. Actions builds a `linux/amd64` image, then authenticates to Google Cloud using Workload Identity Federation. No production credentials enter the build.
5. Actions pushes the commit-tagged image to Artifact Registry and passes the immutable image digest to the VM over an IAP tunnel using expiring SSH keys.
6. The VM pulls that digest, backs up the existing SQLite database, and replaces only the `landar` Compose project's `web` container. It waits for the container health check and the frontend HTTP response. A failed rollout attempts to restore the previous image.

Deployments are serialized; an in-progress release is never canceled by a newer push. A separate VM lock also protects manual releases. GitHub can replace an older pending release with a newer pending release.

## Production layout

| Setting | Lándar value |
| --- | --- |
| GitHub repository | `stephenknoth/landar-ops` |
| HTTPS domain | `landar-ops.stephenknoth.com` |
| Compose project | `landar` |
| Reverse proxy upstream | `127.0.0.1:8002` |
| Container listener | `0.0.0.0:8000` |
| Registry image | `REGION-docker.pkg.dev/PROJECT/landar/landar@sha256:DIGEST` |
| Runtime configuration | `/etc/landar/landar.env` |
| Persistent database | `/var/lib/landar/landar.sqlite3` |
| Database inside container | `/data/landar.sqlite3` |
| Backups | `/var/backups/landar/` |
| Release files | `/opt/landar/releases/COMMIT-RUN-ATTEMPT/` |
| Successful release symlink | `/opt/landar/current` |
| Deployment SSH user | `landar-deploy` |
| Deployment lock | `/run/lock/landar-deploy.lock` |

Finances retains its own port 8000, files, registry image, and Compose project. GMA retains port 8001; Lándar uses port 8002. Local development still uses the existing Makefile on `0.0.0.0:8000`; `make start` and `make stop` do not manage the production container.

The production container runs as UID/GID `10001`, with a read-only root filesystem, a writable `/data` mount and `/tmp` tmpfs, no additional capabilities, and no privilege escalation. It serves the built frontend and API together. Uvicorn trusts forwarded headers from the proxy; the host publishes this container only on loopback, and Caddy must preserve Host and overwrite forwarded headers.

## Prepare the VM and preserve existing records

The reference deployment uses project `tempdata-1595110575469`, VM `sk-dev`, zone `us-west1-b`, and region `us-west1`. These are reference values, not a claim that Lándar infrastructure is already provisioned. Confirm the target before configuring Actions.

The VM needs x86-64 Linux, Docker Engine, Docker Compose with `up --wait`, `sqlite3`, `curl`, `flock`, and a root-configured Artifact Registry credential helper. Reuse the existing Caddy service and IAP SSH access where appropriate; do not replace the finances proxy block or its environment file.

Install the Lándar environment file once, without replacing an existing configuration:

```bash
sudo install -d -m 700 /etc/landar
sudo test ! -e /etc/landar/landar.env
sudo install -m 600 .env.production.example /etc/landar/landar.env
```

Lándar currently stores users, password hashes, sessions, expenses, time entries, payment methods, and audit history in `backend/data/landar.sqlite3`. Migrate that database before the first production release to retain the current accounts and business records. A new empty production directory would create a separate database containing only the original workbook time entries.

At the planned cutover, stop writes to the development instance, then make a consistent SQLite backup into the new data directory. Do not overwrite an existing production database:

```bash
make stop
sudo install -d -o 10001 -g 10001 -m 750 /var/lib/landar
sudo test ! -e /var/lib/landar/landar.sqlite3
sudo sqlite3 -readonly /home/smk/landar/backend/data/landar.sqlite3 \
  ".backup '/var/lib/landar/landar.sqlite3'"
sudo chown 10001:10001 /var/lib/landar/landar.sqlite3
sudo chmod 600 /var/lib/landar/landar.sqlite3
```

Keep the original database and verify the copied users and totals after the first release. The release scripts never upload business data, import a development database, or delete the data directory. Migration is an explicit one-time operation. `LANDAR_DATA_DIR`, `LANDAR_ENV_FILE`, `LANDAR_BACKUP_DIR`, and `LANDAR_LOCK_FILE` can override the default server paths; preserve any overrides in manual release/recovery commands.

Point the domain's DNS to the target VM and add the block from `deploy/Caddyfile.example` to the existing Caddy configuration. It uses `landar-ops.stephenknoth.com` and port 8002. The example enables HTTP basic authentication during initial setup; replace `HASH` using `caddy hash-password` before validating/reloading Caddy. Remove that extra gate only after verifying the migrated administrator account, or creating the first administrator if intentionally starting from an empty database. HTTPS is required because production session cookies are Secure.

## Configure Google Cloud

Create a Docker-format `landar` Artifact Registry repository in the chosen region. Enable Artifact Registry, IAM Credentials, Security Token Service, Compute Engine, and IAP APIs if needed. Grant the VM's attached service account Artifact Registry Reader on this repository, check the VM's access scopes, and configure the registry credential helper for root because the release runs Docker through `sudo`.

Use a dedicated Lándar deployment service account, for example `landar-github-deploy@PROJECT.iam.gserviceaccount.com`, with the same scoped permissions used by finances:

- Artifact Registry Writer on the Lándar image repository.
- A VM-scoped custom role containing `compute.instances.setMetadata`, for temporary metadata-based SSH keys.
- IAP-secured Tunnel User on the target VM/SSH port.
- Project read permissions: `compute.instances.get`, `compute.instances.list`, `compute.projects.get`, `compute.globalOperations.get`, `compute.zoneOperations.get`, and `resourcemanager.projects.get`.
- Service Account User on the VM's attached service account when required for SSH access.

Keep the VM's existing metadata-based SSH mode. The workflow connects as `landar-deploy` through IAP and requests keys expiring after ten minutes. It requires root command execution via `sudo -n` for the release. Reuse or add an IAP firewall rule for TCP 22 from `35.235.240.0/20`, scoped to the target VM, without removing other apps' SSH access. No static SSH private key is uploaded to GitHub.

Create a dedicated Workload Identity pool/provider for `stephenknoth/landar-ops`; the existing finances provider is restricted to its own repository and must not simply be reused or broadened. Use issuer `https://token.actions.githubusercontent.com` and map:

```text
google.subject=assertion.sub
attribute.repository=assertion.repository
attribute.repository_id=assertion.repository_id
attribute.repository_owner_id=assertion.repository_owner_id
```

Find this repository's numeric ID with an authenticated GitHub API request, such as `gh api repos/stephenknoth/landar-ops --jq .id`. Do not copy the finances repository ID. Restrict the provider with the verified repository and owner IDs:

```text
assertion.repository == 'stephenknoth/landar-ops' &&
assertion.repository_id == 'LANDAR_REPOSITORY_ID' &&
assertion.repository_owner_id == 'VERIFIED_OWNER_ID' &&
assertion.ref == 'refs/heads/main' &&
assertion.workflow_ref == 'stephenknoth/landar-ops/.github/workflows/deploy.yml@refs/heads/main' &&
(assertion.event_name == 'push' || assertion.event_name == 'workflow_dispatch')
```

Grant Workload Identity User on the deployment service account to the pool principal set for `attribute.repository_id/LANDAR_REPOSITORY_ID`. Keep the branch/workflow condition in place. Setup references: [Google Workload Identity Federation](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines#github-actions), [IAP](https://docs.cloud.google.com/iap/docs/using-tcp-forwarding), and [expiring SSH keys](https://docs.cloud.google.com/sdk/gcloud/reference/compute/ssh).

## Configure GitHub

Create the `production` environment in `stephenknoth/landar-ops` and restrict deployment branches to `main`. Require reviewers if desired. Require pull requests and both CI jobs before merging where the account plan supports branch protection.

Add these Actions repository variables:

| Variable | Value |
| --- | --- |
| `GCP_PROJECT_ID` | Confirmed Google Cloud project |
| `GCP_REGION` | Registry region, such as `us-west1` |
| `GCP_ARTIFACT_REPOSITORY` | Lándar Docker repository, such as `landar` |
| `GCP_VM_NAME` | Target VM, such as the existing `sk-dev` |
| `GCP_VM_ZONE` | Target zone, such as `us-west1-b` |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Lándar provider's full resource name |
| `GCP_DEPLOY_SERVICE_ACCOUNT` | Lándar deployment service account email |
| `DEPLOY_ENABLED` | Leave unset or `false` until setup and migration are complete |

Set `VITE_ANALYTICS_SITE_ID` in the GitHub `production` environment to the analytics site ID. The release image embeds it at frontend build time. Leave it unset to disable tracking.

These identifiers are configuration, not credentials. Google Cloud access uses short-lived OIDC credentials; the local GitHub SSH key is only for Git access and is unrelated to deployment authentication. Application settings stay on the VM. Actions are pinned to the same commits as the reference repository; Dependabot checks them weekly.

Once CI, VM registry authentication, IAP SSH/sudo access, DNS/Caddy, and database migration are verified, set `DEPLOY_ENABLED=true`. The next push to `main` deploys automatically; **Actions → Release → Run workflow** can release the current `main` commit.

## Rollback and recovery

The release pulls the image before stopping anything and uses SQLite's online backup command before replacement. A failed pull or backup aborts before replacing the running container. Compose waits up to 60 seconds for the image's `/api/health` check; the release also checks the frontend root response. On failure, the script attempts to restore the previous local image and still exits unsuccessfully so Actions reports a failed release. A first deployment has no previous image to restore.

After success, `/opt/landar/current/.env` records the digest. Restart that release with:

```bash
sudo docker compose --project-directory /opt/landar/current \
  --file /opt/landar/current/compose.yaml \
  up --detach --no-build --pull never web
```

Retain previous release directories and images. For an intentional rollback, run a retained release's `deploy/release.sh` with its original digest, then repoint `/opt/landar/current` after success. Image rollback does not reverse SQLite schema changes or restore a database backup. Keep schema changes compatible with the previous image; database restore is a separate recovery action that may discard later writes. Arrange off-VM backups separately and do not prune release images during deployment.

## Local verification

```bash
make check
for script in deploy/*.sh; do bash -n "$script"; done
docker build --target runtime --tag landar:local .
LANDAR_IMAGE=landar:local LANDAR_ENV_FILE="$PWD/.env.production.example" \
  LANDAR_DATA_DIR=/tmp/landar-container-check docker compose config --quiet
```

The Compose command above validates configuration; it does not start production. A local runtime smoke test should use a disposable data directory or named volume, not the live business database. Production image builds use the locked runtime dependencies through `uv`, following the [uv Docker integration](https://docs.astral.sh/uv/guides/integration/docker/) guidance.
