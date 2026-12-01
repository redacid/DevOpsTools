# Development

Stack: [electron-vite](https://electron-vite.org/), React 19, TypeScript,
[Mantine](https://mantine.dev/) 8. Unit tests with Vitest, UI tests with Playwright driving the
built Electron app.

```
src/main/       main process: settings, tasks, installer, GitHub client, sudo, WHOIS, IPC
src/preload/    typed window.api bridge
src/shared/     types shared by main and renderer
src/renderer/   React UI (pages/, pages/tasks/, pages/tools/)
e2e/            Playwright UI tests
docs/           this site (MkDocs) and its screenshots
```

```bash
make deps         # npm ci
make dev          # run with hot reload
make check        # typecheck + lint + tests
make test         # unit tests (vitest)
make test-e2e     # UI tests: builds the app and drives it with Playwright
make package      # deb, rpm, AppImage -> dist/
make help         # all targets
```

## Screenshots

The images on this site and in the README are taken by a Playwright script from the built
app, in a throwaway home directory with a sample package list:

```bash
make screenshots   # writes docs/images/*.png; needs network for the lookups
```

## This site

```bash
make docs          # serves the site at http://127.0.0.1:8000 with live reload
```

It is built with [Material for MkDocs](https://squidfunk.github.io/mkdocs-material/) and
published to GitHub Pages by the `docs` workflow on every push to `main` that touches `docs/`,
`mkdocs.yml` or `RELEASING.md`.
