# PitchLens Desktop (Task 3A)

Electron + React desktop shell for the local PitchLens player database. The
renderer never talks to SQLite, `fmsave`, the filesystem, or a child process
directly: every request goes through a small preload bridge, validated IPC
handlers in the main process, and a Python sidecar over NDJSON stdio.

## What is implemented

- Hardened Electron window (`contextIsolation`, `sandbox`, no Node integration,
  no `remote`, navigation/window-open/permission denial, CSP).
- Python sidecar manager: dev `python -m pitchlens_backend.rpc`, packaged
  PyInstaller onedir path, request-id matching, timeouts, progress forwarding,
  stderr log file, graceful shutdown and process-tree cleanup.
- IPC whitelist: `save:import`, `save:list`, `save:summary`, `player:search`,
  `player:get`, `export:playersCsv`, `export:playersXlsx`. Comparison,
  shortlist, preset, role, dashboard, and save auto-detection are intentionally
  not exposed.
- Save Import page: native file dialog, live stage/percent progress, result
  summary, experimental-build banner for `known_build=false`, registry-level
  quality counts, and a switchable import list. Switching imports resets the
  player database filters and pagination.
- Player Database: TanStack Table + virtualization, server-side pagination,
  search, age/CA/PA ranges, positions, club, nation (`#<nation_id>` fallback),
  sortable/configured columns, CSV/XLSX export.
- Player Profile: all 52 grouped attributes with field-level tri-state badges,
  CA/PA, positions, contract, data-quality details. Missing values render as
  `—`; `not_applicable` renders as `N/A`; absent fields are not rendered.

## Development

Requirements: Node.js 22+, pnpm, Python 3.12 with the backend virtualenv at
`backend/.venv` (see the repository README).

```powershell
# install desktop dependencies
pnpm --dir apps/desktop install

# run Vite + Electron in development
pnpm --dir apps/desktop dev

# production renderer/main/preload build
pnpm --dir apps/desktop build
pnpm --dir apps/desktop start
```

The Electron shell must not be started with `ELECTRON_RUN_AS_NODE=1`. That
variable is set by some terminal environments; clear it first:

```powershell
$env:ELECTRON_RUN_AS_NODE = $null
```

Runtime environment variables:

| Variable | Purpose |
| --- | --- |
| `PITCHLENS_DB` | SQLite database path. In dev it defaults to `backend/var/real.db` when present (else `backend/var/desktop-dev.db`); `userData/pitchlens.db` when packaged. |
| `PITCHLENS_USER_DATA` | Isolated Electron `userData` directory (used by tests and multiple local profiles). |
| `PITCHLENS_SIDECAR` | Explicit packaged sidecar executable; otherwise `resources/sidecar/pitchlens-backend/pitchlens-backend.exe` (onedir) or the flat fallback. |

Packaged PyInstaller output is not produced by Task 3A; the manager already
resolves the onedir layout that Task 4's packaging step will ship.

## Tests

The Playwright suite launches the real Electron app and the real Python
sidecar. It has two clearly separated groups:

```powershell
# synthetic demo data: import list, database, profile, export, security
pnpm --dir apps/desktop exec playwright test --project=mock

# real archive import (takes ~40 s) and the enhanced backend/var/real.db
pnpm --dir apps/desktop exec playwright test --project=real
```

- `mock` uses `tests/.tmp/e2e-demo.db`, seeded by `scripts/seed_demo_db.py`.
  It contains a 60-player experimental build and a 5-player known build,
  including a nameless nation for the `#<nation_id>` fallback.
- `real` imports a local save pointed to by `PITCHLENS_REAL_SAVE` through the
  actual UI (the save is never committed) and asserts 42,347 players, build
  `27.1.1+2511875`, the experimental banner, the bundled nation map (English
  nation labels, no bare numeric id), and a verified profile. It also opens
  `backend/var/real.db` and checks both quality scopes.
- Tests are tagged `[mock]` / `[real]` in their titles. Failures store
  screenshots and traces under `tests/results/`; visual artifacts are written
  to `tests/artifacts/`. Both directories are ignored.

`known_build=false` is independent of manual CA/PA promotion: a real import of
the checked FM27 build still displays the experimental banner even though CA/PA
are verified for that build.

## Quality scopes

`save.summary` exposes two counts that must not be added together:

| Scope | Rows | Real import | UI |
| --- | --- | --- | --- |
| Field registry (`field_quality.entity_uid = '*'`) | 86 | 61 verified / 24 unconfirmed / 0 missing / 1 N/A | Default four tiles |
| Entity x field (all `field_quality` rows) | 337 | 288 verified / 48 unconfirmed / 0 missing / 1 N/A | Collapsible details |

The 251 extra rows are per-nation `nation.name` evidence. The registry is the
“how many registered fields are trustworthy” view; the entity scope is the
“how many evidence rows exist” view. `real-save.spec.ts` checks the registry
scope and the 337-row details; `real-existing.spec.ts` does the same against the
enhanced `backend/var/real.db`.

## Security model

- `preload.ts` exposes only the whitelisted API object, deep-frozen; it never
  exposes `ipcRenderer`.
- `ipc.ts` rejects calls from untrusted frames, validates both request and
  response shapes with zod, and maps errors to user-visible `IpcResult` values.
- File paths are only obtained from native dialogs in the main process; the
  renderer cannot read arbitrary paths.
- Sidecar stdout is reserved for NDJSON protocol frames; stderr is drained to
  `userData/logs/sidecar.stderr.log`, with main-process logs in `main.log`.
