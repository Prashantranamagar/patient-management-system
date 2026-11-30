#!/bin/sh
# Apply pending migrations, then serve the API.
set -e
flask db upgrade
exec gunicorn --bind "0.0.0.0:${PORT:-5000}" --workers "${WEB_CONCURRENCY:-2}" --access-logfile - wsgi:app
