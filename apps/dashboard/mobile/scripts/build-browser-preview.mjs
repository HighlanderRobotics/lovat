import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const cli = fileURLToPath(new URL('../node_modules/expo/bin/cli', import.meta.url));
const result = spawnSync(process.execPath, [cli, 'export', '--platform', 'web', '--output-dir', 'dist-web', '--max-workers', '2'], {
  cwd: app, env: { ...process.env, EXPO_PUBLIC_LOVAT_BROWSER_PREVIEW: '1' }, stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
