# DevOpsTools

Desktop installer for DevOps CLI tools (from GitHub releases or direct package links) plus a set
of everyday utilities. Linux.

The previous Kotlin / Compose Desktop version is kept in the
[`kotlin_final_release_before_electron`](https://github.com/redacid/DevOpsTools/tree/kotlin_final_release_before_electron)
branch. Configuration is compatible with it: `~/.devopstools/settings.json` and
`~/.devopstools/tasks.json`.

## Features

- **Packages**: install or update tools from GitHub releases (deb, rpm, archive or binary,
  picked for this system) or package links; installed vs selected vs latest versions; update
  everything outdated in one go (the menu shows how many); download the package list from the
  `tasks` branch
- **Network**: subnet calculator, WHOIS, DNS lookup (with resolver comparison), port check,
  TLS certificate chain
- **Security**: JWT decoder and signature check, hashes and checksums, password / UUID /
  secret / SSH key generators, Kubernetes Secret decoder and builder
- **Data & text**: format converter (JSON, JSONL, YAML, XML, TOML, INI, .env, CSV, TSV), text
  and JSON/YAML diff, regex tester with pattern generation, Base64, number bases, Unix
  timestamps, cron expressions
- **Other**: colour picker with screen eyedropper, spiral antenna calculator
- Ctrl+K to jump to any page; light / dark / system theme
- Updates itself (deb, rpm or AppImage): checks at startup and every 2 hours, then asks,
  installs automatically or stays off, as chosen in Settings
- System information, logs, settings

## Development

Stack: electron-vite, React 19, TypeScript, Mantine 8.

```
src/main/       main process: settings, tasks, installer, GitHub client, sudo, WHOIS, IPC
src/preload/    typed window.api bridge
src/shared/     types shared by main and renderer
src/renderer/   React UI (pages/, pages/tasks/, pages/tools/)
```

```bash
make deps      # npm ci
make dev       # run with hot reload
make check     # typecheck + lint + tests
make test      # unit tests (vitest)
make test-e2e  # UI tests: builds the app and drives it with Playwright
make package   # deb, rpm, AppImage -> dist/
make help      # all targets
```

## Releasing

Push a version tag and CI publishes the release. See [RELEASING.md](RELEASING.md).
