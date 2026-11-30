#!/bin/sh
# Apply pending migrations, then serve the API.
set -e
flask db upgrade
# gthread workers: browsers keep idle pre-opened connections, which would block sync workers.
exec gunicorn --bind "0.0.0.0:${PORT:-5000}" --workers "${WEB_CONCURRENCY:-2}" \
  --worker-class gthread --threads 4 --access-logfile - wsgi:app
