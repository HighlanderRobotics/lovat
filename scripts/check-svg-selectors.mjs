import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

// The patched selector major must still support react-native-svg's custom XML
// AST adapter, including its default function export and compound selectors.
const require = createRequire(pathToFileURL(resolve('package.json')));
const svgRequire = createRequire(require.resolve('react-native-svg/package.json'));
const { default: select } = await import(pathToFileURL(svgRequire.resolve('css-select')));
const element = (tag, props = {}, children = []) => {
	const node = { tag, props, children, parent: null };
	for (const child of children) if (typeof child === 'object') child.parent = node;
	return node;
};
const rect = element('rect', { class: 'active', fill: 'red' });
const circle = element('circle', { id: 'other' });
const group = element('g', {}, [rect, circle]);
const svg = element('svg', {}, [group]);
const isTag = (node) => typeof node === 'object' && node !== null;
const adapter = {
	isTag,
	getAttributeValue: (node, name) => node.props[name],
	hasAttrib: (node, name) => Object.hasOwn(node.props, name),
	getChildren: (node) => isTag(node) ? node.children : [],
	getName: (node) => node.tag,
	getParent: (node) => node.parent,
	getSiblings: (node) => node.parent?.children || [node],
	getText: (node) => typeof node === 'string' ? node : node.children.map(adapter.getText).join(''),
	removeSubsets: (nodes) => [...new Set(nodes)].filter((node) => {
		for (let parent = node.parent; parent; parent = parent.parent) {
			if (nodes.includes(parent)) return false;
		}
		return true;
	})
};
assert.deepEqual(select('g > rect.active[fill="red"]', svg, { xmlMode: true, adapter }), [rect]);
assert.deepEqual(select('#other', svg, { xmlMode: true, adapter }), [circle]);
console.log('SVG selector API verified');
