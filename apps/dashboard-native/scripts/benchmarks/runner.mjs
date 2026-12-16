import { performance } from 'node:perf_hooks';

export function summarize(samples) {
  if (!samples.length) throw new RangeError('At least one sample is required');
  const sorted = samples.toSorted((a, b) => a - b);
  const index = Math.floor(sorted.length / 2);
  return {
    medianMs: sorted.length % 2 ? sorted[index] : (sorted[index - 1] + sorted[index]) / 2,
    p95Ms: sorted[Math.ceil(sorted.length * .95) - 1],
  };
}

/** Each sample is the mean time per operation in one batch. */
export function measure(run, { samples, iterations, warmup }, now = () => performance.now()) {
  for (const [name, value] of Object.entries({ samples, iterations, warmup })) {
    if (!Number.isSafeInteger(value) || value < (name === 'warmup' ? 0 : 1)) {
      throw new RangeError('Invalid benchmark ' + name);
    }
  }

  let checksum = 0;
  function batch(count) {
    for (let i = 0; i < count; i++) checksum += run(i);
  }
  batch(warmup);
  checksum = 0;
  const timings = Array.from({ length: samples }, () => {
    const start = now();
    batch(iterations);
    return (now() - start) / iterations;
  });
  return { ...summarize(timings), checksum };
}
