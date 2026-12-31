import assert from 'node:assert/strict';
import { parentPort, workerData } from 'node:worker_threads';
import { set_env } from '../.svelte-kit/output/server/env.js';

// Kit 3 resolves its runtime environment when the route module first loads.
// A new worker per case isolates those values without changing production code.
const { configuration, token, scenario, loadOnly } = workerData;
set_env(configuration);
const { actions, load } =
	await import('../.svelte-kit/output/server/entries/pages/(with-nav)/contact/_page.server.ts.js');
const requests = [];
global.fetch = async (url, options) => {
	const destination = String(url);
	const record = { url: destination, method: options?.method };
	if (destination === 'https://www.google.com/recaptcha/api/siteverify') {
		record.secret = options.body.get('secret');
		record.token = options.body.get('response');
		requests.push(record);
		if (scenario === 'network') throw new TypeError('Network unavailable');
		if (scenario === 'http') return new Response('invalid json', { status: 503 });
		if (scenario === 'json') return new Response('invalid json');
		return Response.json(scenario);
	}
	assert.equal(destination, configuration.SLACK_WEBHOOK, 'No unexpected outbound requests');
	record.body = String(options.body);
	requests.push(record);
	return new Response('ok');
};
if (loadOnly) {
	parentPort.postMessage({ value: load(), requests });
} else {
	const data = new FormData();
	data.set('name', 'Test Person');
	data.set('email', 'test@example.com');
	data.set('message', 'A question about Lovat');
	if (token !== null)
		data.set('g-recaptcha-response', token === 'FILE_TOKEN' ? new Blob(['invalid']) : token);
	try {
		const value = await actions.default({
			request: new Request('https://example.invalid/contact', { method: 'POST', body: data })
		});
		parentPort.postMessage({ status: value.status, requests });
	} catch (error) {
		if (typeof error?.status !== 'number') throw error;
		parentPort.postMessage({ status: error.status, location: error.location, requests });
	}
}
