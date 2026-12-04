#!/bin/sh
set -e

# Creates:
# 1) NOLOGIN roles from 03__roles.sql in advance to bind runtime privileges
# 2) DB_MIGRATOR_USER - owns the autooffer schema and runs Liquibase
# 3) DB_APP_USER - runtime role used by Spring Boot (non-superuser)
if [ -n "${DB_MIGRATOR_PASSWORD_FILE:-}" ] && [ -f "${DB_MIGRATOR_PASSWORD_FILE}" ]; then
    DB_MIGRATOR_PASSWORD="$(tr -d '\r\n' < "${DB_MIGRATOR_PASSWORD_FILE}")"
fi
if [ -n "${DB_APP_PASSWORD_FILE:-}" ] && [ -f "${DB_APP_PASSWORD_FILE}" ]; then
    DB_APP_PASSWORD="$(tr -d '\r\n' < "${DB_APP_PASSWORD_FILE}")"
fi

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    DO \$\$
    BEGIN
        IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
            CREATE EXTENSION IF NOT EXISTS vector SCHEMA public;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_read')  THEN CREATE ROLE app_read  NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_write') THEN CREATE ROLE app_write NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_admin') THEN CREATE ROLE app_admin NOLOGIN; END IF;
    END \$\$;

    CREATE ROLE ${DB_MIGRATOR_USER} WITH LOGIN PASSWORD '${DB_MIGRATOR_PASSWORD}';
    GRANT ALL PRIVILEGES ON DATABASE ${POSTGRES_DB} TO ${DB_MIGRATOR_USER};
    GRANT CREATE ON SCHEMA public TO ${DB_MIGRATOR_USER};
    GRANT app_read, app_write, app_admin TO ${DB_MIGRATOR_USER} WITH ADMIN OPTION;

    CREATE ROLE ${DB_APP_USER} WITH LOGIN PASSWORD '${DB_APP_PASSWORD}';
    GRANT app_admin TO ${DB_APP_USER};
EOSQL
