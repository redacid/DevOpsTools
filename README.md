# DevOpsTools (Electron)

Electron port of [DevOpsTools](https://github.com/redacid/DevOpsTools) (Kotlin/Compose Desktop).
Config stays compatible: `~/.devopstools/settings.json`, `~/.devopstools/tasks.json`.

Stack: electron-vite, React 19, TypeScript, Mantine 8.

```
src/main/       main process: settings, logger, sysinfo, IPC handlers
src/preload/    typed window.api bridge
src/shared/     types shared by main and renderer
src/renderer/   React UI (pages/)
```

```bash
npm install
npm run dev
npm run build:linux   # deb, rpm, AppImage -> dist/
```
