#!/bin/sh
# Las migraciones corren solo al publicar la versión real, no en las vistas previas.
set -e
if [ "$VERCEL_ENV" = "production" ]; then
  : "${DATABASE_URL_DIRECT:?Falta DATABASE_URL_DIRECT en Vercel}"
  npm run db:migrate
fi
npx next build
