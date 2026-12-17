#!/bin/sh
# Container start-up for the Vercel runtime.
# Runtime environment variables only exist now (not at image build), so the
# config/route/view caches are built here, on each cold start.
set -e

cd /var/www/html

php artisan optimize

# Apply pending migrations. A failure is logged but must not keep the web
# server from starting, so errors stay visible in the runtime logs.
php artisan migrate --force || echo "start-app: migrations failed" >&2

exec apache2-foreground
