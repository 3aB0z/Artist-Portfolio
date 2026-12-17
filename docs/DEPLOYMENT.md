# Deployment

Production runs on free tiers:

- **App:** Vercel (Hobby), using the **Container Runtime** (beta) with `Dockerfile.vercel`.
- **Database:** Supabase Postgres (free), project `artist-portfolio` (`jrxqewzszvdeqfycfuei`, us-east-1).
- **Image storage:** Supabase Storage, public bucket `media`, through its S3-compatible API.

## How it works

- `Dockerfile.vercel` has two stages. The build stage (PHP 8.4 + Node 22) installs Composer dependencies without dev packages and runs `npm run build`; Wayfinder needs PHP during the Vite build. The runtime stage runs PHP 8.4 on Apache with `pdo_pgsql`, serving `public/` on port 80.
- `docker/start.sh` runs on every cold start. It runs `php artisan optimize` (environment variables only exist at runtime), then `php artisan migrate --force`, then starts Apache.
- The container filesystem is ephemeral, so nothing that must persist is stored on it. Sessions and cache live in Postgres. Uploaded images go to `MEDIA_DISK` through `App\Support\MediaStorage`, which stores each image's public URL.
- Locally nothing changes: `MEDIA_DISK` defaults to `public` and images live under `/storage/...`.

## Environment variables (Vercel → Project → Settings → Environment Variables)

Set these for **Production** (and Preview if you use preview deploys).
Values marked *secret* must be copied from the Supabase dashboard or generated; never commit them.

| Variable | Value |
|---|---|
| `APP_NAME` | `Artist Portfolio` |
| `APP_ENV` | `production` |
| `APP_DEBUG` | `false` |
| `APP_KEY` | *secret*: output of `php artisan key:generate --show` |
| `APP_URL` | the production URL, e.g. `https://artist-portfolio-3ab0zs-projects.vercel.app` |
| `LOG_CHANNEL` | `stderr` |
| `LOG_LEVEL` | `info` |
| `DB_CONNECTION` | `pgsql` |
| `DB_HOST` | Supabase → Connect → **Session pooler** host (`aws-…-us-east-1.pooler.supabase.com`) |
| `DB_PORT` | `5432` |
| `DB_DATABASE` | `postgres` |
| `DB_USERNAME` | `postgres.jrxqewzszvdeqfycfuei` |
| `DB_PASSWORD` | *secret*: database password (Supabase → Project Settings → Database → reset if unknown) |
| `DB_SSLMODE` | `require` |
| `SESSION_DRIVER` | `database` |
| `CACHE_STORE` | `database` |
| `QUEUE_CONNECTION` | `sync` |
| `MEDIA_DISK` | `s3` |
| `AWS_ACCESS_KEY_ID` | *secret*: Supabase → Storage → S3 Connection → new access key |
| `AWS_SECRET_ACCESS_KEY` | *secret*: shown once, when that key is created |
| `AWS_DEFAULT_REGION` | `us-east-1` |
| `AWS_BUCKET` | `media` |
| `AWS_ENDPOINT` | `https://jrxqewzszvdeqfycfuei.storage.supabase.co/storage/v1/s3` |
| `AWS_USE_PATH_STYLE_ENDPOINT` | `true` |
| `AWS_URL` | `https://jrxqewzszvdeqfycfuei.supabase.co/storage/v1/object/public/media` |

Use the **session pooler**, not the direct `db.<ref>.supabase.co` host: the direct host is IPv6-only on the free plan.
Use the session pooler rather than the transaction pooler too, because Laravel uses prepared statements.

## First deploy

1. Set the variables above, then redeploy.
2. On the first cold start, migrations create the schema.
3. Create the admin user once, from a local shell pointed at production. Choose the password yourself.
   Set the production `DB_*` variables in that shell, then run:
   ```
   php artisan tinker
   >>> App\Models\User::create(['name' => '…', 'email' => '…', 'password' => bcrypt('…'), 'is_admin' => true])->forceFill(['email_verified_at' => now()])->save();
   ```
4. Optionally seed categories: `php artisan db:seed --class=CategorySeeder --force`, run with the same environment.

## Limits to know

- **Upload size:** Vercel caps request bodies at about **4.5 MB**, so images larger than that fail even though the app's validation allows 10 MB. Resize images before uploading. Larger images would need direct-to-storage (presigned) uploads.
- **Hobby plan:** free within its limits (Active CPU 4 h, 1M invocations per month). Going over **pauses** the site (HTTP 503) instead of billing. The Hobby plan is also for **non-commercial** use only, so before selling artwork, move to Pro or another host.
- **Cold starts:** after 5 minutes without traffic the container scales to zero. The next request runs `start.sh` first, so it is slower.
- **Free Supabase:** projects pause after about a week with no activity. Restore them from the dashboard.
