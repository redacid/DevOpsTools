# DevOpsTools

Desktop app for Linux that installs and updates DevOps CLI tools — from GitHub releases or direct
package links — and bundles the everyday utilities a DevOps engineer reaches for. Everything runs
locally; lookups go straight from your machine to the servers you query.

[Install :material-download:](install.md){ .md-button .md-button--primary }
[Latest release :material-github:](https://github.com/redacid/DevOpsTools/releases/latest){ .md-button }

![Package list](images/packages.png)

## What's inside

- **[Package installer](packages.md)** — install, update, uninstall and roll back CLI tools
  from GitHub releases (deb, rpm, archive or binary, picked for this system) or direct links,
  with checksum verification, desktop notifications and a tray icon.
- **[Network](tools.md#network)** — subnet calculator and VLSM planner, WHOIS, DNS lookup with
  resolver comparison, port check, ping and traceroute, TLS certificate chain, HTTP client with
  timing breakdown.
- **[Security](tools.md#security)** — JWT encoder and decoder, hashes and checksums, password /
  UUID / secret / SSH key generators, Kubernetes Secret decoder and builder.
- **[Data and text](tools.md#data-and-text)** — format converter, text and JSON/YAML diff,
  regex tester, Base64, URL tools, number bases, units, Unix timestamps, cron expressions.
- **[Other](tools.md#other)** — colour picker with screen eyedropper, QR codes, spiral antenna
  calculator, system information.

![Command palette](images/palette.png)

Ctrl+K (or a global shortcut) jumps to any page. Light, dark or system theme; English and
Ukrainian; 12- or 24-hour clock. The app [updates itself](settings.md#updates).
