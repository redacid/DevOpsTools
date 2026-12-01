# DevOpsTools

[![CI](https://github.com/redacid/DevOpsTools/actions/workflows/ci.yml/badge.svg)](https://github.com/redacid/DevOpsTools/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/redacid/DevOpsTools?sort=semver)](https://github.com/redacid/DevOpsTools/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Desktop app for Linux that installs and updates DevOps CLI tools (from GitHub releases or direct
package links) and bundles the everyday utilities a DevOps engineer reaches for: subnet
calculator, DNS and TLS checks, HTTP client, JWT, format converter, diff, regex, cron and more.
Everything runs locally.

**Documentation:** <https://redacid.github.io/DevOpsTools/>

![Package list](docs/images/packages.png)

## Install

Download a package from the [latest release](https://github.com/redacid/DevOpsTools/releases/latest):

```bash
sudo apt install ./devopstools_*_amd64.deb      # Debian, Ubuntu
sudo dnf install ./devopstools_*_x86_64.rpm     # Fedora, RHEL
chmod +x devopstools_*_x86_64.AppImage && ./devopstools_*_x86_64.AppImage
```

The app updates itself afterwards (Settings → Updates).

## Features

### Package installer

Install or update tools from GitHub releases (deb, rpm, archive or plain binary, picked for this
system) or from direct links, optionally checksum-verified. Add a tool by pasting its GitHub URL,
update everything outdated in one go, uninstall or roll back to one of the last three versions.
Background checks raise desktop notifications; the app can live in the tray.

### Tools

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/subnet.png" alt="Subnet calculator"><br><b>Subnet calculator</b> with bit view, VLSM planner and CIDR overlap check</td>
    <td width="50%" valign="top"><img src="docs/images/dns.png" alt="DNS lookup"><br><b>DNS lookup</b> of all record types; TXT split into SPF / DMARC / verification keys; resolver comparison</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/tls.png" alt="TLS certificate"><br><b>TLS certificate</b> chain with validity, SANs and fingerprints, or decode a PEM</td>
    <td width="50%" valign="top"><img src="docs/images/http.png" alt="HTTP client"><br><b>HTTP client</b> with DNS / connect / TLS / TTFB timing and copy as curl</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/ping.png" alt="Ping and traceroute"><br><b>Ping and traceroute</b> with a live latency chart, jitter and loss</td>
    <td width="50%" valign="top"><img src="docs/images/jwt.png" alt="JWT encoder and decoder"><br><b>JWT encoder and decoder</b> with every claim explained, validity timeline and signature check</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/converter.png" alt="Format converter"><br><b>Format converter</b> between JSON, JSONL, YAML, XML, TOML, INI, .env, CSV and TSV</td>
    <td width="50%" valign="top"><img src="docs/images/regex.png" alt="Regex tester"><br><b>Regex tester</b> with highlighted matches, named groups and pattern generation</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/cron.png" alt="Cron expression"><br><b>Cron expression</b> in plain English, next runs and a week heatmap</td>
    <td width="50%" valign="top"><img src="docs/images/timestamp.png" alt="Unix timestamp"><br><b>Unix timestamp</b> in any unit, with date picker, time zones and ISO week</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/diff-light.png" alt="Text diff"><br><b>Text diff</b> side by side or unified, also structural JSON / YAML (light theme)</td>
    <td width="50%" valign="top"><img src="docs/images/qr.png" alt="QR codes"><br><b>QR codes</b> for text and Wi-Fi, with an optional logo; copy or save as PNG</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/antenna.png" alt="Spiral antenna calculator"><br><b>Spiral antenna calculator</b> with a to-scale model and performance estimate</td>
    <td width="50%" valign="top"><img src="docs/images/palette.png" alt="Command palette"><br><b>Command palette</b> Ctrl+K or a global shortcut jumps to any page</td>
  </tr>
</table>

Also: WHOIS, port check, hashes and checksums, password / UUID / secret / SSH key generators,
Kubernetes Secret decoder and builder, Base64, URL encoding and parsing, number bases, units and
transfer time, colour picker with screen eyedropper, system information (interfaces, routes,
listening ports and their processes) and logs.

### Everywhere

- Ctrl+K (or a global shortcut) jumps to any page; favourites and recent tools
- Light, dark or system theme; English and Ukrainian; 12- or 24-hour clock
- Remembers tool inputs (never secrets) between runs
- Updates itself: checks at startup and every 2 hours, then asks, installs automatically or stays
  off

The previous Kotlin / Compose Desktop version is kept in the
[`kotlin_final_release_before_electron`](https://github.com/redacid/DevOpsTools/tree/kotlin_final_release_before_electron)
branch. Configuration is compatible with it: `~/.devopstools/settings.json` and
`~/.devopstools/tasks.json`.

## Development

Stack: electron-vite, React 19, TypeScript, Mantine 8.

```
src/main/       main process: settings, tasks, installer, GitHub client, sudo, WHOIS, IPC
src/preload/    typed window.api bridge
src/shared/     types shared by main and renderer
src/renderer/   React UI (pages/, pages/tasks/, pages/tools/)
docs/           documentation site (Zensical) and screenshots
```

```bash
make deps         # npm ci
make dev          # run with hot reload
make check        # typecheck + lint + tests
make test         # unit tests (vitest)
make test-e2e     # UI tests: builds the app and drives it with Playwright
make screenshots  # regenerate docs/images with Playwright
make docs         # preview the documentation site
make package      # deb, rpm, AppImage -> dist/
make help         # all targets
```

## Releasing

Push a version tag and CI publishes the release. See [RELEASING.md](RELEASING.md).

## License

[MIT](LICENSE)
