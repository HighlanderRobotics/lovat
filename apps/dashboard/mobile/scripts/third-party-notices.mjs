import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(path.join(root, file), 'utf8');
const json = file => JSON.parse(read(file));
const lockText = read('package-lock.json');
const { packages } = JSON.parse(lockText);
const digest = value => createHash('sha256').update(value).digest('hex');
const output = 'src/features/compliance/third-party-notices.json';
const selectionFile = 'compliance/package-selection.json';
const npmPath = name => 'node_modules/' + name;
const nameOf = location => location.split('node_modules/').at(-1);
// These published packages omit the upstream license file. Keep the fallback pinned
// to the reviewed version; a package upgrade must not silently reuse the old notice.
const missingFiles = {
  '@expo/ui@58.1.2': ['node_modules/expo/LICENSE', 'Expo repository root license, also shipped in expo@58.1.3'],
  '@react-native-community/slider@5.2.1': ['compliance/upstream/react-native-slider-5.2.1.txt', 'Callstack react-native-slider v5.2.1, LICENSE.md'],
  '@react-native/asset-utils@0.88.2': ['node_modules/react-native/LICENSE', 'React Native 0.88.2 monorepo license'],
  '@react-native/js-polyfills@0.88.2': ['node_modules/react-native/LICENSE', 'React Native 0.88.2 monorepo license'],
  '@react-native/virtualized-lists@0.88.2': ['node_modules/react-native/LICENSE', 'React Native 0.88.2 monorepo license'],
  '@react-native/normalize-colors@0.88.2': ['node_modules/react-native/LICENSE', 'React Native 0.88.2 monorepo license'],
  '@react-native/normalize-colors@0.74.89': ['compliance/upstream/react-native-0.74.89.txt', 'React Native at npm gitHead a2066d73, LICENSE'],
};
const firstParty = new Set(['@highlanderrobotics/magnolia-react-native', '@highlanderrobotics/magnolia-tokens']);
const localPackages = new Set(['@lovat/forms', '@lovat/games', '@lovat/contracts', '@lovat/dashboard-core']);
function isLocal(location) {
  const name = nameOf(location);
  if (!localPackages.has(name)) return false;
  const entry = packages[location];
  assert(entry?.link && entry.resolved === '../../../packages/' + name.split('/')[1], 'Expected repository-owned dependency: ' + name);
  return true;
}
const sorted = items => [...items].sort();
const normalize = text => text.replace(/\r\n/g, '\n').trimEnd() + '\n';
const pretty = data => JSON.stringify(data, null, 2) + '\n';

function collect(bundleDirectory) {
  const observed = new Map();
  const add = (location, evidence) => {
    assert(packages[location] && !packages[location].dev, 'Not a runtime lock entry: ' + location);
    const entry = observed.get(location) ?? new Set();
    entry.add(evidence);
    observed.set(location, entry);
  };
  const findLocation = input => {
    const segments = input.replaceAll('\\', '/').match(/(?:^|\/)(node_modules\/.*)$/)?.[1].split('/');
    while (segments?.length) {
      const candidate = segments.join('/');
      if (packages[candidate]) return candidate;
      segments.pop();
    }
  };
  const readSources = map => map.sources ?? map.sections?.flatMap(item => readSources(item.map)) ?? [];
  const platforms = new Set();
  for (const file of readdirSync(bundleDirectory, { recursive: true }).filter(file => file.endsWith('.map'))) {
    const platform = file.replaceAll('\\', '/').match(/(?:^|\/)js\/(android|ios|web)\//)?.[1];
    if (!platform) continue;
    const sources = readSources(JSON.parse(readFileSync(path.join(bundleDirectory, file), 'utf8')));
    if (!sources.length) continue;
    platforms.add(platform);
    for (const source of sources) {
      if (!/(?:^|\/)node_modules\//.test(source)) continue;
      const location = findLocation(source);
      assert(location, 'Unrecognized bundled package: ' + source);
      add(location, platform + ' JS');
    }
  }
  assert.deepEqual(sorted(platforms), ['android', 'ios', 'web'], 'Supply sourcemaps from all three release exports');

  const autolink = (command, platform) => JSON.parse(execFileSync(
    path.join(root, 'node_modules/.bin/expo-modules-autolinking'), [command, '--platform', platform, '--json'],
    { cwd: root, encoding: 'utf8' },
  ));
  for (const [platform, label] of [['apple', 'iOS autolink'], ['android', 'Android autolink']]) {
    for (const mod of autolink('resolve', platform).modules) {
      // Pods/projects may be nested hoists. Verify the exact package version, not just its name.
      const locations = (mod.pods ?? mod.projects ?? []).map(item => findLocation(item.podspecDir ?? item.sourceDir))
        .filter(location => location && nameOf(location) === mod.packageName && packages[location].version === mod.packageVersion);
      const matches = locations.length ? locations : Object.keys(packages).filter(location => location &&
        nameOf(location) === mod.packageName && packages[location].version === mod.packageVersion);
      assert(matches.length, 'Unrecognized autolinked module: ' + mod.packageName);
      for (const location of matches) add(location, label);
    }
  }
  for (const platform of ['ios', 'android']) {
    for (const dep of Object.values(autolink('react-native-config', platform).dependencies)) {
      const location = findLocation(dep.root);
      assert(location, 'Unrecognized React Native module: ' + dep.name);
      add(location, platform + ' autolink');
    }
  }
  for (const name of Object.keys(json('package.json').dependencies)) add(npmPath(name), 'direct dependency');
  const scanner = npmPath('barcode-detector');
  if (observed.has(scanner)) {
    const decoder = npmPath('zxing-wasm');
    // The Metro map lists the wrapper but not the separately fetched WebAssembly resource.
    assert.equal(json(scanner + '/package.json').dependencies['zxing-wasm'], packages[decoder]?.version);
    add(decoder, 'web QR decoder');
  }
  return Object.fromEntries(sorted(observed.keys()).filter(location => !isLocal(location)).map(location => [location, sorted(observed.get(location))]));
}

function build(selection) {
  for (const name of Object.keys(json('package.json').dependencies)) if (!isLocal(npmPath(name))) assert(selection[npmPath(name)], 'Missing direct dependency: ' + name);
  const records = new Map();
  const texts = {};
  function attach(text, source) {
    const normalized = normalize(text);
    assert(normalized.trim().length > 30, 'Empty license or notice: ' + source);
    const id = digest(normalized);
    texts[id] = normalized;
    return { id, source };
  }
  function put(entry) {
    const key = entry.name + '@' + entry.version;
    const prior = records.get(key);
    if (prior) {
      assert.equal(entry.license, prior.license, 'Different license declarations for ' + key);
      assert.deepEqual(sorted(entry.notices.map(n => n.id)), sorted(prior.notices.map(n => n.id)),
        'Different attribution text for ' + key);
      prior.evidence = sorted(new Set([...prior.evidence, ...entry.evidence]));
      return;
    }
    records.set(key, { ...entry, key });
  }
  for (const [location, evidence] of Object.entries(selection)) {
    const pkg = json(location + '/package.json');
    const name = nameOf(location);
    const data = packages[location];
    assert(data && !data.dev && data.version === pkg.version && pkg.name === name, 'Lock/package mismatch for ' + location);
    const version = pkg.version;
    if (firstParty.has(name)) {
      assert.equal(pkg.license, 'UNLICENSED');
      continue; // Project-owned packages are not assigned a third-party license.
    }
    assert(pkg.license && pkg.license !== 'UNLICENSED', 'Review license for ' + name);
    const files = readdirSync(path.join(root, location), { withFileTypes: true })
      .filter(file => file.isFile() && /^(licen[cs]es?|copying|copyright|notice|unlicense)(?:[.\-_ ]|$)/i.test(file.name))
      .map(file => file.name).sort();
    const notices = files.map(file => attach(read(location + '/' + file), name + ' / ' + file));
    if (!files.some(file => /^(licen[cs]es?|copying|unlicense)(?:[.\-_ ]|$)/i.test(file))) {
      const exception = missingFiles[name + '@' + version];
      assert(exception, 'No published license text or reviewed source for ' + name + '@' + version);
      notices.push(attach(read(exception[0]), exception[1]));
    }
    if (name === '@react-native/js-polyfills' && version === '0.88.2') {
      // console.js vendors Node's inspect and embeds a separate copyright/license.
      const consoleSource = read(location + '/console.js');
      const attribution = /^(  \/\/ Copyright Joyent,[\s\S]*?  \/\/ USE OR OTHER DEALINGS IN THE SOFTWARE\.)/m.exec(consoleSource);
      assert(attribution, 'Verify the vendored Node console attribution');
      notices.push(attach(attribution[1].split('\n').map(line => line.replace(/^  \/\/ ?/, '')).join('\n'),
        '@react-native/js-polyfills / console.js (vendored Node inspect)'));
    }
    put({ name, version, license: pkg.license, notices, evidence });
  }
  const wasm = records.get('zxing-wasm@3.1.9');
  if (wasm) {
    // zxing-wasm 3.1.9's ZXING_CPP_COMMIT names the exact upstream reader revision.
    put({ name: 'ZXing-C++ (web QR decoder)', version: '16f1d281f280700abb73ea14b16f6af197a98a09', license: 'Apache-2.0',
      notices: [attach(read('compliance/upstream/zxing-cpp.txt'), 'ZXing-C++ upstream LICENSE'),
        attach(read('compliance/upstream/zxing-wasm-wrapper.txt'), 'zxing-wasm v3.1.9 / src/cpp/LICENSE')],
      evidence: ['web QR decoder'] });
  } else if (selection[npmPath('zxing-wasm')]) {
    throw new Error('Verify the ZXing-C++ and wrapper notices for the new WebAssembly version.');
  }
  return { lockSha256: digest(lockText), packages: sorted(records.keys()).map(key => records.get(key)),
    texts: Object.fromEntries(sorted(Object.keys(texts)).map(id => [id, texts[id]])) };
}

const [mode, dir] = process.argv.slice(2);
if (mode === '--write') {
  assert(dir, 'Pass the Expo sourcemap directory');
  const selection = collect(path.resolve(dir));
  const result = build(selection);
  writeFileSync(path.join(root, selectionFile), pretty(selection));
  writeFileSync(path.join(root, output), pretty(result));
  console.log('Recorded', result.packages.length, 'third-party notices');
} else {
  assert(mode === '--check' || mode === '--verify-bundles', 'Use --check, --write <export>, or --verify-bundles <export>');
  const selection = json(selectionFile);
  if (mode === '--verify-bundles') {
    assert(dir, 'Pass the Expo sourcemap directory');
    assert.deepEqual(collect(path.resolve(dir)), selection, 'Bundled or autolinked packages changed; regenerate the notice inventory');
  }
  const result = build(selection);
  assert.equal(json(output).lockSha256, result.lockSha256, 'Lockfile changed; re-export and regenerate the license inventory');
  assert.equal(read(output), pretty(result), 'Third-party notices are stale; run licenses:generate');
  console.log('Verified', result.packages.length, 'third-party notices');
}
