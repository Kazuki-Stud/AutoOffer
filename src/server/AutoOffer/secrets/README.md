# Docker Secrets Directory

Production secret files (`*.txt`) are gitignored and consumed by `docker-compose.prod.yml` via `/run/secrets/*`:

- `db_superuser_password.txt`
- `db_migrator_password.txt`
- `db_app_password.txt`
- `jwt_secret.txt`
- `device_token_pepper.txt`
- `ch_password.txt`
- `grafana_admin_password.txt`
- `llm_api_key.txt` (server-side LLM API key; leave empty if running offline/Ollama fallback only)

Create each file with a strong random value (without a trailing newline), for example with OpenSSL:

    for f in db_superuser_password db_migrator_password db_app_password jwt_secret device_token_pepper ch_password grafana_admin_password; do
      openssl rand -hex 24 | tr -d '\n' > "secrets/${f}.txt"
    done
    printf "" > secrets/llm_api_key.txt
