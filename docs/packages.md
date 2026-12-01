# Packages

![Package list](images/packages.png)

The **Packages** page lists the tools from `~/.devopstools/tasks.json` with the latest version
available and the one installed. A version in yellow means an update is waiting.

- **Download package list** fetches a shared list from the URL in [Settings](settings.md).
- **Add** creates a tool; paste a GitHub repository URL to fill most fields in.
- **Update all** installs every outdated, enabled tool in one go.
- **▶** installs the configured version (`install_version`), **⏭** installs the latest release;
  **⋯** opens uninstall, roll back (to one of the last three installed versions) and edit.
- **Only updates** and the filter narrow the list.

While the app runs (also from the tray) it checks for new versions every two hours and shows a
desktop notification.

## Where tools come from

=== "GitHub release"

    The installer reads the release (latest or a pinned `install_version`) and picks the asset
    for this system using the patterns in Settings → *Application patterns*: deb, rpm, an
    archive or a plain binary. Set `asset` to force a file name. With `parse_release_notes` the
    release notes are searched for download links too, for projects that publish packages
    elsewhere.

    ```json
    {
      "name": "helm",
      "description": "The Kubernetes package manager",
      "binary_name": "helm",
      "install_type": "github",
      "version_cmd": "version --short",
      "enabled": true,
      "install_version": "latest",
      "github": {
        "url": "https://github.com/helm/helm",
        "api_url": "https://api.github.com/repos/helm/helm",
        "parse_release_notes": true
      }
    }
    ```

=== "Package link"

    A direct URL to a package, archive or binary. `sha256` is either the checksum itself or the
    URL of a `sha256sum`-style file; the download is rejected when it does not match.

    ```json
    {
      "name": "kubectl",
      "binary_name": "kubectl",
      "install_type": "package",
      "version_cmd": "version --client",
      "enabled": true,
      "install_version": "latest",
      "package": {
        "link": "https://dl.k8s.io/release/v1.35.3/bin/linux/amd64/kubectl",
        "sha256": "https://dl.k8s.io/release/v1.35.3/bin/linux/amd64/kubectl.sha256"
      }
    }
    ```

## Fields

| Field                            | Meaning                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------------- |
| `name`, `description`            | Shown in the list                                                                        |
| `binary_name`                    | Executable placed in the install path, and run to read the installed version             |
| `version_cmd`, `version_pattern` | Arguments that print the version, and an optional regex to pick it out                   |
| `disable_version_check`          | Don't run the binary to compare versions                                                 |
| `enabled`                        | Included in _Update all_ and background checks                                           |
| `install_version`                | `latest` or a fixed version                                                              |
| `after_install_cmd`              | Command run after installing (`flag` turns it on, `sudo` runs it as root)                |
| `after_unpack_install_cmd`       | Package links only: command run inside the unpacked archive, e.g. `aws/install --update` |

Installing deb or rpm packages, or into a system directory, asks for your sudo password once.
