# Install

DevOpsTools is built for Linux x86-64. Download a package from the
[latest release](https://github.com/redacid/DevOpsTools/releases/latest).

=== "Debian / Ubuntu"

    ```bash
    sudo apt install ./devopstools_*_amd64.deb
    ```

=== "Fedora / RHEL"

    ```bash
    sudo dnf install ./devopstools_*_x86_64.rpm
    ```

=== "AppImage"

    ```bash
    chmod +x devopstools_*_x86_64.AppImage
    ./devopstools_*_x86_64.AppImage
    ```

Then start **DevOpsTools** from the application menu, or run `devopstools`.

## Verify a download

Each release has a `SHA256SUMS` file. When it is signed, `SHA256SUMS.sig` is an Ed25519
signature that the app itself checks before updating.

```bash
sha256sum -c --ignore-missing SHA256SUMS
```

Release tags are signed with GPG; see [Releasing](releasing.md#signing).

## Updates

After the first install the app keeps itself up to date: it checks at startup and every two
hours, then offers the update, installs it automatically, or does nothing — see
[Settings](settings.md#updates). deb and rpm updates go through the system package manager and
ask for your sudo password; the AppImage replaces its own file.

## Coming from the Kotlin version

The earlier Kotlin / Compose Desktop version lives in the
[`kotlin_final_release_before_electron`](https://github.com/redacid/DevOpsTools/tree/kotlin_final_release_before_electron)
branch. Its configuration is read as is: `~/.devopstools/settings.json` and
`~/.devopstools/tasks.json`.
