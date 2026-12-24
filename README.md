# IT Ops Center Lite

Self-hosted tracking for recurring IT controls. Define each check once (backup restore test, patching, access review, certificate expiry and so on) and give it a frequency. IT Ops Center then creates a task for every period, shows what is due or overdue, and records when each task was closed and why.

![Dashboard](docs/screenshots/dashboard.png)

- Dashboard with monthly and year-to-date compliance, a 12-month trend and workload per owner
- Task list, control library and monthly calendar
- English and Turkish interface
- Runs on your own server with Docker. Your data stays on your network.

## Lite and Pro

Lite is free and open source (AGPL-3.0). It is built for one person running the checks. **[IT Ops Center Pro](https://canyelgedik.gumroad.com/l/itops-center)** adds what a team needs:

| | Lite | Pro |
| --- | :---: | :---: |
| Dashboard, tasks, controls, calendar | ✓ | ✓ |
| English and Turkish interface | ✓ | ✓ |
| Active controls | up to 15 | unlimited |
| User accounts | 1 administrator | unlimited, with Administrator / Editor / Operator / Viewer roles |
| Activity log (every sign-in and change, with client IP) | | ✓ |
| Backup and restore scripts, nightly backup with retention | | ✓ |
| Commercial licence, no AGPL obligations | | ✓ |

Moving to Pro keeps your data: extract Pro into the same folder and run `./install.sh`. The database is the same.

## Requirements

- A Linux server (or VM) with **Docker Engine 24+** and the **Docker Compose v2** plugin (`docker compose`)
- 1 CPU, 1 GB RAM and 2 GB of free disk space are enough for a small team
- Internet access during installation, to download the base images

## Installation

```bash
git clone https://github.com/canyelgedik/itops-center-lite.git
cd itops-center-lite
sudo bash install.sh
```

The installer asks for:

| Question | Default | Notes |
| --- | --- | --- |
| Web port | 80 | Port the web interface listens on |
| Time zone | the server's time zone | Used for "today" and all due dates, e.g. `Europe/London` |
| Default language | en | `en` or `tr`; can be changed later in Settings |
| Administrator username | admin | |
| Administrator password | generated | Shown once at the end; change it after signing in |
| Example controls | yes | 8 common IT checks you can edit or archive |

It writes everything to `.env` (readable only by root), with random database and session keys. It then builds the containers, starts them and prints the address to open. Once the first administrator exists, the installer removes its password from `.env`.

For an unattended installation, use `sudo bash install.sh --yes` and preset values with environment variables: `HTTP_PORT`, `APP_TIMEZONE`, `DEFAULT_LANGUAGE`, `APP_USERNAME`, `APP_PASSWORD`, `SEED_SAMPLE_DATA`.

To configure by hand instead, copy `.env.example` to `.env`, replace every `CHANGE_ME` value, then run `docker compose up -d --build`.

## First steps

1. Sign in with the administrator account and change the password (user menu > Change password).
2. **Settings > Organisation**: set your organisation name and default language.
3. **Controls**: review the example controls, set owners, and add your own.

## How tasks work

- Every active control gets one task per period: weekly (Monday to Sunday), monthly, quarterly, semi-annual or annual. The due date is the last day of the period.
- **Daily** controls are tracked as one confirmation task per month.
- Tasks are created automatically up to the *planning horizon* (default 3 months ahead).
- A task can be completed or marked *not applicable* (a reason is required), and it can be reopened.
- Compliance = completed / (all tasks − not applicable).
- Controls are never deleted; archiving keeps their history.

## Day-to-day operation

All commands are run from the installation folder.

| Task | Command |
| --- | --- |
| Status | `docker compose ps` |
| Logs | `docker compose logs -f backend` |
| Stop | `docker compose down` |
| Start | `docker compose up -d` |

> **Never run `docker compose down -v`.** The `-v` flag deletes the database volume and all data.

### Backups

Back up the database without stopping the application:

```bash
mkdir -p backups
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > backups/itops-$(date +%F).sql.gz
```

Keep a copy of `.env` as well, and store both somewhere other than this server. Pro includes ready-made backup and restore scripts with retention.

### Updating

1. Take a backup (see above).
2. `git pull`
3. Run `sudo bash install.sh`. It sees the existing `.env`, rebuilds and restarts. Database changes are applied automatically on start.

### HTTPS

The application serves plain HTTP. For access beyond a trusted internal network, put it behind a reverse proxy that terminates TLS (Nginx, Caddy, Traefik, or your load balancer). Pass `X-Real-IP` and `X-Forwarded-For` so sign-in limits apply to the real client address.

## Configuration reference (`.env`)

| Variable | Purpose |
| --- | --- |
| `HTTP_PORT` | Web port (default 80) |
| `APP_TIMEZONE` | IANA time zone for dates and due dates (default UTC) |
| `DEFAULT_LANGUAGE` | `en` or `tr`, used until changed in Settings |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Internal database; never exposed outside Docker |
| `SECRET_KEY` | Signs sign-in sessions. Changing it signs everyone out |
| `APP_USERNAME`, `APP_PASSWORD` | First administrator, used only while no users exist |
| `SEED_SAMPLE_DATA` | Create example controls on first start (`true` / `false`) |
| `API_DOCS` | `true` serves interactive API documentation at `/api/docs` (default `false`) |

Session length, lockout after failed sign-ins, the due-soon warning, the planning horizon and the compliance colour thresholds are all set in **Settings** in the web interface.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| The page does not open | `docker compose ps`: all four services should be *running*; is the port open in the firewall? |
| "Could not load..." messages | `docker compose logs backend` |
| Backend restarts with `Unknown APP_TIMEZONE` | Use a valid IANA name in `.env`, then `docker compose up -d` |
| Administrator password lost | See below |

**Resetting a lost administrator password:**

```bash
docker compose exec backend python -c "
import db, auth
db.init_pool()
with db.get_cursor() as cur:
    cur.execute('UPDATE users SET password_hash=%s, token_version=token_version+1, active=TRUE WHERE username=%s',
                (auth.hash_password('NEW-PASSWORD-HERE'), 'admin'))
print('done')"
```

## Security notes

- Passwords are stored as bcrypt hashes; sessions are signed tokens that expire (default 12 hours).
- Changing your password ends your other open sessions at once.
- Failed sign-ins lock the username for a while (Settings > Security), and Nginx limits sign-in attempts per client address.
- The web server sends a strict Content Security Policy and other security headers.
- Only port 80 (or your `HTTP_PORT`) is published; the database and API are reachable only inside Docker.
- The interactive API documentation is off unless `API_DOCS=true`.
- Serve the application over HTTPS (see above) whenever it is reachable beyond a trusted network.
- Keep `.env` and your backups private.

## Support

Open an issue on GitHub and include the *System information* block from **Settings**. Pro customers get support through the seller page.

---

IT Ops Center Lite — design and development by Can Yelgedik. Licensed under the GNU Affero General Public License v3.0; see `LICENSE`.
