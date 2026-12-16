import { cpus } from 'node:os';
import { parseArgs } from 'node:util';
import { dashboardCases, fixtureVersion } from './dashboard-cases.mjs';
import { measure } from './runner.mjs';

const { values } = parseArgs({
  options: {
    json: { type: 'boolean' },
    quick: { type: 'boolean' },
  },
});
const settings = values.quick
  ? { samples: 3, iterations: 12, warmup: 12 }
  : { samples: 30, iterations: 400, warmup: 1200 };
const report = {
  fixtureVersion,
  machine: {
    node: process.version, platform: process.platform, arch: process.arch,
    cpu: cpus()[0]?.model ?? 'unknown',
  },
  settings,
  results: dashboardCases.map(({ id, input, run }) => ({ id, input, ...measure(run, settings) })),
};
if (values.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`Dashboard logic benchmarks | Node ${report.machine.node} | ${report.machine.platform}/${report.machine.arch}`);
  console.log(`${settings.samples} samples × ${settings.iterations} operations, after ${settings.warmup} warmup operations`);
  console.table(report.results.map(({ id, input, medianMs, p95Ms }) => ({
    benchmark: id, input, 'median µs/op': (medianMs * 1000).toFixed(2), 'p95 µs/op': (p95Ms * 1000).toFixed(2),
  })));
}
