# Settings

Settings live in `~/.devopstools/settings.json`; the **Settings** page edits them.

| Setting              | Meaning                                                                    |
| -------------------- | -------------------------------------------------------------------------- |
| Install path         | Where binaries go, e.g. `/usr/local/bin` or `~/.local/bin`                 |
| Temp path            | Download and unpack directory                                              |
| Package list URL     | Shared package list used by _Download package list_                        |
| GitHub token         | Optional; raises the GitHub API limit from 60 to 5000 requests an hour     |
| Log level            | Detail in the **Logs** page                                                |
| Language             | System, English or Ukrainian                                               |
| Time format          | System, 24-hour or 12-hour, for date-time pickers and times shown in tools |
| Application patterns | Asset file name globs per OS, architecture and install type                |

## Updates

| Mode                      | Behaviour                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------ |
| Don't check for updates   | Nothing runs in the background                                                                         |
| Check and offer to update | At startup and every two hours; asks before installing (default)                                       |
| Update automatically      | Installs new versions as they appear; deb / rpm may ask for the sudo password, restart when convenient |

Updates are verified against the release's signed `SHA256SUMS` when the release has a
signature.

## Background

- **Notify about package updates** — desktop notification when your tools have new versions.
- **Keep running in the tray** — closing the window leaves the app in the tray; quit from its
  menu.
- **Global shortcut** — shows the window with the page switcher from anywhere (default
  `Ctrl+Alt+D`; may not work under Wayland).
- **Forget remembered tool inputs** — clears what the tools saved between runs.
