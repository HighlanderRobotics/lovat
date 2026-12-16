import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';

const root = new URL('../../../src/', import.meta.url);
const sources = readdirSync(root, { recursive: true })
  .filter(file => /\.tsx?$/.test(file)).map(file => file.replaceAll(path.sep, '/'));
const code = file => ts.createSourceFile(file, readFileSync(new URL(file, root), 'utf8'), ts.ScriptTarget.Latest, true);
const ownedBy = (file, dir) => file.startsWith(dir + '/');

test('pages compose components without making other layers depend on the route hierarchy', () => {
  const failures = [];
  for (const file of sources.filter(file => !ownedBy(file, 'pages') && file !== 'App.tsx')) {
    function inspect(node) {
      const specifier = ts.isImportDeclaration(node) || ts.isExportDeclaration(node) ? node.moduleSpecifier
        : ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
            ts.isIdentifier(node.expression) && node.expression.text === 'require') ? node.arguments[0] : undefined;
      if (specifier && ts.isStringLiteral(specifier) && specifier.text.startsWith('.')) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier.text));
        if (ownedBy(target, 'pages')) failures.push(file + ' → ' + target);
      }
      ts.forEachChild(node, inspect);
    }
    inspect(code(file));
  }
  assert.deepEqual(failures, []);
});

test('UI and feature logic do not construct Lovat endpoints or use a raw transport', () => {
  const failures = [];
  for (const file of sources.filter(file => !ownedBy(file, 'lib'))) {
    function inspect(node) {
      if ((ts.isStringLiteral(node) || ts.isTemplateHead(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
          /^\/v[12]\//.test(node.text)) failures.push(file + ': inline endpoint');
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) &&
          ['fetch', 'request', 'requestApp'].includes(node.expression.text)) failures.push(file + ': raw transport call');
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) &&
          /\/api\/(?:client|session-client)(?:\.ts)?$/.test(node.moduleSpecifier.text)) {
        failures.push(file + ': private transport import');
      }
      ts.forEachChild(node, inspect);
    }
    inspect(code(file));
  }
  assert.deepEqual(failures, []);
});

test('Dashboard folders contain no more than 15 directly contained files', () => {
  const app = new URL('../../../', import.meta.url);
  const oversized = [];
  function check(folder, recurse) {
    const entries = readdirSync(new URL(folder, app), { withFileTypes: true })
      .filter(entry => !entry.name.startsWith('.') && entry.name !== '__pycache__');
    const files = entries.filter(entry => entry.isFile() || entry.isSymbolicLink()).length;
    if (files > 15) oversized.push(folder + ': ' + files);
    if (recurse) {
      for (const entry of entries) if (entry.isDirectory()) check(folder + entry.name + '/', true);
    }
  }
  check('./', false);
  for (const area of ['src/', 'test/', 'assets/', 'scripts/']) check(area, true);
  assert.deepEqual(oversized, [], 'Group related files by responsibility');
});
