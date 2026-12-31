import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';

const configuration = {
	RECAPTCHA_SITE_KEY: 'test-site-key',
	RECAPTCHA_SECRET_KEY: 'test-secret-key',
	SLACK_WEBHOOK: 'https://example.invalid/slack'
};
function run(
	config = configuration,
	scenario = { success: true },
	token = 'test-token',
	loadOnly = false
) {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL('./contact-fixture.mjs', import.meta.url), {
			workerData: { configuration: config, token, scenario, loadOnly }
		});
		worker.once('message', resolve);
		worker.once('error', reject);
		worker.once('exit', (code) => {
			if (code !== 0) reject(new Error('Contact fixture exited: ' + code));
		});
	});
}

test('the contact page exposes only the public site key', async () => {
	const result = await run(configuration, null, null, true);
	assert.deepEqual(result.value, { recaptchaSiteKey: configuration.RECAPTCHA_SITE_KEY });
	assert.deepEqual(result.requests, []);
});
test('missing configuration blocks delivery', async () => {
	for (const key of ['RECAPTCHA_SITE_KEY', 'RECAPTCHA_SECRET_KEY']) {
		const result = await run({ ...configuration, [key]: '' });
		assert.equal(result.status, 503);
		assert.deepEqual(result.requests, []);
	}
});
test('missing, blank, and file tokens block delivery', async () => {
	for (const token of [null, '', '  ', 'FILE_TOKEN']) {
		const result = await run(configuration, null, token);
		assert.equal(result.status, 400);
		assert.deepEqual(result.requests, []);
	}
});
test('failed, expired, and malformed verification results never reach Slack', async () => {
	for (const response of [
		{ success: false, 'error-codes': ['timeout-or-duplicate'] },
		{ success: 'true' },
		{},
		null
	]) {
		const result = await run(configuration, response);
		assert.equal(result.status, 400);
		assert.deepEqual(
			result.requests.map((request) => request.url),
			['https://www.google.com/recaptcha/api/siteverify']
		);
	}
});
test('provider and network failures block delivery with a retryable error', async () => {
	for (const response of ['http', 'network', 'json']) {
		const result = await run(configuration, response);
		assert.equal(result.status, 503);
		assert.deepEqual(
			result.requests.map((request) => request.url),
			['https://www.google.com/recaptcha/api/siteverify']
		);
	}
});
test('verified messages reach Slack only after successful verification', async () => {
	const result = await run();
	assert.equal(result.status, 303);
	assert.equal(result.location, '/contact/success');
	assert.deepEqual(
		result.requests.map((request) => request.url),
		['https://www.google.com/recaptcha/api/siteverify', configuration.SLACK_WEBHOOK]
	);
	assert.equal(result.requests[0].method, 'POST');
	assert.equal(result.requests[0].secret, configuration.RECAPTCHA_SECRET_KEY);
	assert.equal(result.requests[0].token, 'test-token');
	assert(result.requests[1].body.includes('A question about Lovat'));
	assert(!result.requests[1].body.includes(configuration.RECAPTCHA_SECRET_KEY));
});
