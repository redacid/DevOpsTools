/** ipcRenderer.invoke wraps errors as "Error invoking remote method 'x': Error: msg" — keep just msg. */
export const ipcError = (err: unknown): string =>
  String((err as Error)?.message ?? err).replace(
    /^Error invoking remote method '[^']+': (\w*Error: )?/,
    ''
  )
