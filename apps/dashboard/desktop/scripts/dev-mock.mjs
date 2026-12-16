import { spawn } from 'node:child_process';
const child = spawn(
	process.execPath,
	[
		'node_modules/vite/bin/vite.js',
		'--host',
		'127.0.0.1',
		'--port',
		'1420',
		...process.argv.slice(2),
	],
	{ stdio: 'inherit', env: { ...process.env, VITE_DASHBOARD_MOCK: 'true' } },
);
for (const signal of ['SIGINT', 'SIGTERM'])
	process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 1));
