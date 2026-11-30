# DevOpsTools

Desktop installer for DevOps CLI tools (from GitHub releases or direct package links) plus a set
of everyday utilities. Linux.

The previous Kotlin / Compose Desktop version is kept in the
[`kotlin_final_release_before_electron`](https://github.com/redacid/DevOpsTools/tree/kotlin_final_release_before_electron)
branch. Configuration is compatible with it: `~/.devopstools/settings.json` and
`~/.devopstools/tasks.json`.

## Features

- **Packages**: install or update tools from GitHub releases (deb, rpm, archive or binary,
  picked for this system) or package links (optionally checksum-verified); quick add from a
  GitHub URL; update everything outdated in one go; uninstall and roll back to one of the last
  3 versions; background checks with desktop notifications and a tray icon
- **System information**: OS and hardware, network interfaces, routes, listening ports with
  their processes, DNS servers, ARP table
- **Network**: subnet calculator with VLSM planner and CIDR overlap check, WHOIS, DNS lookup
  (with resolver comparison), port check, ping and traceroute, TLS certificate chain, HTTP
  client with timing breakdown
- **Security**: JWT decoder and signature check, hashes and checksums, password / UUID /
  secret / SSH key generators, Kubernetes Secret decoder and builder
- **Data & text**: format converter (JSON, JSONL, YAML, XML, TOML, INI, .env, CSV, TSV), text
  and JSON/YAML diff, regex tester with pattern generation, Base64, URL encoding and parsing,
  number bases, units and transfer time, Unix timestamps, cron expressions
- **Other**: colour picker with screen eyedropper, QR codes (text, Wi-Fi), spiral antenna
  calculator
- Ctrl+K (or a global shortcut) to jump to any page, favorites and recent tools, light / dark /
  system theme, English and Ukrainian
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
