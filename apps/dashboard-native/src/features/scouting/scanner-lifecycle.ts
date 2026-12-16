export function scannerCanRead(current: boolean, appState: string | null | undefined, permissionGranted: boolean) {
  return current && appState === 'active' && permissionGranted;
}
