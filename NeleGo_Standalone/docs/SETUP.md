# Setup and troubleshooting

Follow the Windows instructions in the root README. PowerShell users can run npm.cmd without changing the script execution policy.

| Symptom | Check |
|---|---|
| Backend cannot connect | Start Docker Desktop and run docker compose ps. Check DATABASE_URL and the database credentials in the private .env. |
| Docker reports a port collision | Choose an available POSTGRES_PORT and update DATABASE_URL and TEST_DATABASE_URL to match it. |
| Test database is missing | Use a dedicated PostgreSQL database for TEST_DATABASE_URL. The local Compose initializer creates nelego_test when it initializes a fresh volume. |
| Routes are unavailable | Check ROUTING_BASE_URL and prepare the regional OSRM graph as documented in PRODUCTION.md. |
| PostgreSQL reports an unavailable extension | Install the PostGIS package matching the PostgreSQL major version. Have an administrator enable postgis and pg_trgm. |
| Old SQLite data does not appear | Run the migration command against a fresh target before starting the new app. |
| Frontend cannot reach the guide | Check http://localhost:3001/api/health and the backend terminal. |
