# Docker Secrets Directory

Production secret files (`*.txt`) are gitignored and consumed by `docker-compose.prod.yml` via `/run/secrets/*`:

- `db_superuser_password.txt`
- `db_migrator_password.txt`
- `db_app_password.txt`
- `jwt_secret.txt`
- `device_token_pepper.txt`
- `ch_password.txt`
- `grafana_admin_password.txt`

Generate placeholder or random local secret files with `scripts/build-pipeline.ps1 -InitSecrets` (or `scripts/build-pipeline.sh --init-secrets`).
