import contactLink from '#lib/design/contactLink.json';
import type { RouteName } from '#lib/app/routing/routes.ts';
import type { AppAction } from '#lib/app/actions.ts';
import { nodes } from '#lib/design/behaviors.ts';
import { textOf, type DesignNode } from '#lib/design/model.ts';

const lookupNavigation = {
	Overview: 'lookup.summary',
	Data: 'lookup.overview',
	Matches: 'lookup.matches-reference',
	Metrics: 'lookup.data-metrics',
	Breakdowns: 'lookup.data-breakdowns',
	Notes: 'lookup.data-notes',
} as const;
const open = (
	route: RouteName,
	params?: Record<string, string>,
): AppAction => ({ type: 'navigation.open', route, params });

function mark(node: DesignNode, action: AppAction, label = textOf(node)) {
	node.action = action;
	node.actionLabel = label;
	for (const child of nodes(node).slice(1)) child.passive = true;
}

export function enhanceReviewScene(tree: DesignNode, route: RouteName) {
	const all = nodes(tree);
	const elements = all.filter((node) => !node.passive);
	const label = (text: string) =>
		elements.findLast((node) => node.tag !== 'p' && textOf(node) === text);
	const action = (text: string, next: AppAction) => {
		const node =
			elements.find(
				(part) => part.control === 'button' && textOf(part) === text,
			) ?? label(text);
		if (node) mark(node, next, text);
	};
	const named = (name: string, next: AppAction, accessibleName: string) => {
		const node = elements.find((node) => node.name === name);
		if (node) mark(node, next, accessibleName);
	};

	if (
		route === 'settings.home' ||
		route === 'settings.analyst' ||
		route === 'settings.message-sent'
	) {
		const contact = label('Contact us');
		if (contact) mark(contact, open('settings.contact'), 'Contact us');
		else {
			const logout = all.find(
				(node) => node.name === 'ListItem' && textOf(node) === 'Log out',
			);
			const group = all.find(
				(node) => logout && node.children.includes(logout),
			);
			if (group && logout) {
				const item = structuredClone(contactLink) as DesignNode;
				mark(item, open('settings.contact'), 'Contact us');
				group.children.splice(group.children.indexOf(logout), 0, item);
			}
		}
	}
	if (route === 'settings.contact') {
		const fields = all.filter((node) => node.control === 'field');
		fields.forEach((field, index) => {
			field.control = 'input';
			field.inputKey = index === 0 ? 'contact.subject' : 'contact.message';
			field.label = index === 0 ? 'Subject' : 'Message';
			field.placeholder = textOf(field);
			field.value = '';
			field.multiline = index === 1;
			field.reviewContact = true;
		});
		action('Send Message', { type: 'contact.send' });
		const counter = all.find(
			(node) => node.tag === 'p' && /^\d+ \/ 280$/.test(textOf(node)),
		);
		if (counter) counter.reviewText = 'contact-length';
	}
	if (route === 'settings.message-sent') {
		const toast = all.find((node) => node.name === 'Toast');
		if (toast) toast.children = ['Message sent'];
	}
	if (route === 'apiKeys.copy-confirmation') {
		const field = all.find((node) => node.name === 'SearchField');
		if (field) {
			field.control = undefined;
			const token = nodes(field).find(
				(part) => part.tag === 'p' && textOf(part).startsWith('lvt-'),
			);
			if (token) token.reviewText = 'api-key-token';
		}
		named('lucide/copy', { type: 'apiKeys.copy' }, 'Copy API key');
		action('Done', { type: 'apiKeys.finish' });
	}
	if (route === 'picklists.settings') {
		const sheet = all.find((node) => node.name === 'Sheet');
		if (sheet) sheet.reviewSheet = true;
	}
	if (route === 'forms.empty') {
		const topBar = all.find((node) => node.name === 'TopBar');
		const add = topBar && nodes(topBar).find((node) => node.name === 'Action');
		if (add) mark(add, open('forms.create'), 'Create form');
	}
	if (route === 'picklists.list' || route === 'picklists.empty') {
		const topBar = all.find((node) => node.name === 'TopBar');
		const primary =
			topBar && nodes(topBar).find((node) => node.name === 'Action');
		if (primary)
			mark(
				primary,
				{ type: 'picklists.manage', operation: 'add' },
				'Create picklist',
			);
		const search = all.find((node) => node.name === 'SearchField');
		if (search) {
			search.control = 'input';
			search.label = 'Search picklists';
			search.inputKey = 'search:picklists';
			search.value = '';
		}
		const rows = all.filter((node) => node.name === 'ListItem');
		const parent = all.find(
			(node) => rows.length && node.children.includes(rows[0]),
		);
		if (parent) parent.reviewPicklistList = true;
	}
	if (
		route.startsWith('picklists.') &&
		!['picklists.list', 'picklists.empty', 'picklists.create'].includes(route)
	) {
		named('lucide/settings', open('picklists.settings'), 'Picklist settings');
		for (const item of all.filter((node) => node.tag === 'p')) {
			if (textOf(item) === 'DCMP 1st Pick') item.reviewText = 'picklist-title';
			if (textOf(item).startsWith('DCMP 1st Pick -'))
				item.reviewText = 'picklist-team-title';
		}
		if (route === 'picklists.team') {
			const identity = all.find(
				(item) =>
					item.tag === 'div' &&
					/^8033 Highlander Robotics #5 5-2-0$/.test(textOf(item)),
			);
			if (identity) {
				for (const part of nodes(identity)) {
					const text = textOf(part);
					if (part.tag === 'p' && text === '8033')
						part.reviewText = 'picklist-team-number';
					else if (part.tag === 'p' && text === 'Highlander Robotics')
						part.reviewText = 'picklist-team-name';
					else if (part.tag === 'p' && text === '#5')
						part.reviewText = 'picklist-team-rank';
					else if (part.tag === 'p' && text === '5-2-0')
						part.reviewText = 'picklist-team-record';
					else if (part.tag === 'img') part.reviewText = 'picklist-team-logo';
				}
			}
		}

		const rows = all.filter((node) =>
			node.children.some(
				(child) =>
					typeof child !== 'string' &&
					['114', '5940', '8033', '7426'].some((team) =>
						new RegExp(`^${team} .+ 98$`).test(textOf(child)),
					),
			),
		);
		for (const team of [114, 5940, 8033, 7426]) {
			const row = rows.find((node) =>
				new RegExp(`^(?:[1-4] )?${team} .+ 98$`).test(textOf(node)),
			);
			if (row) {
				mark(row, { type: 'picklists.team', team }, textOf(row));
				row.reviewPicklistTeam = team;
				const rank = nodes(row).find(
					(node) => node.tag === 'p' && /^[1-4]$/.test(textOf(node)),
				);
				if (rank) rank.reviewText = `picklist-rank:${team}`;
				const score = nodes(row).find(
					(node) => node.tag === 'p' && textOf(node) === '98',
				);
				if (score) score.reviewText = `picklist-score:${team}`;
			}
		}
		for (const [title, operation] of [
			['Share to team', 'share'],
			['Edit picklist', 'edit'],
			['Duplicate', 'duplicate'],
			['Export as CSV', 'export'],
			['Delete', 'delete'],
			['Unlock', 'unlock'],
			['Reset to weighted mode', 'reset'],
		] as const) {
			const option = all.find(
				(node) => node.name === 'Option' && textOf(node) === title,
			);
			if (option) mark(option, { type: 'picklists.manage', operation }, title);
			else action(title, { type: 'picklists.manage', operation });
		}
		action('Unlock Picklist', open('picklists.unlock'));
		action('View in Team Lookup', { type: 'picklists.lookup', matches: false });
		action('View matches', { type: 'picklists.lookup', matches: true });
	}
	if (route === 'picklists.create') {
		const name = all.find((node) => node.control === 'field');
		if (name) {
			name.control = 'input';
			name.label = 'Name';
			name.placeholder = 'First Picks';
			name.inputKey = 'picklists.name';
			name.value = '';
		}
		for (const weight of all.filter((node) => node.name === 'Weight')) {
			weight.reviewWeight = textOf(weight).replace(/\s+3x$/, '');
		}
		action('Create Picklist', { type: 'picklists.manage', operation: 'save' });
		const submit = all.find(
			(node) => node.control === 'button' && textOf(node) === 'Create Picklist',
		);
		if (submit) submit.reviewText = 'picklist-submit';
	}
	if (route === 'strategy.home') {
		for (const [prefix, target] of [
			['8033’s next match', 'strategy.match'],
			['Match Plans', 'strategy.match'],
			['Predicted Qual Rankings', 'scouting.rankings.score'],
			['Match Predictor', 'match.pre.blue'],
			['Alliance Viewer', 'alliances.home'],
			['Quick Whiteboard', 'strategy.match'],
		] as const) {
			const row = elements.find(
				(node) =>
					node.name === '' &&
					textOf(node).startsWith(prefix + ' ') &&
					nodes(node).some((child) => child.name === 'Chevron'),
			);
			if (row)
				mark(
					row,
					open(
						target,
						prefix === 'Quick Whiteboard' ? { tab: 'whiteboards' } : undefined,
					),
					prefix,
				);
		}
	}
	if (route === 'strategy.match') {
		for (const tab of all.filter((node) => node.name === 'Tab')) {
			const title = textOf(tab);
			mark(tab, { type: 'strategy.tab', tab: title }, title);
			tab.reviewTab = 'strategy';
		}
		const tabList = all.find((node) => node.name === 'TabList');
		const parent = all.find(
			(node) => tabList && node.children.includes(tabList),
		);
		parent?.children.push({
			tag: 'div',
			name: 'Strategy content',
			style: 'width:100%',
			children: [],
			reviewStrategy: true,
		});
	}
	if (route.startsWith('raw.')) {
		action('Overview', open('raw.overview'));
		action('Timeline', open('raw.timeline'));
		named('lucide/flag', open('settings.contact'), 'Report an issue');
	}
	if (route === 'scouting.matches.no-results') {
		const filter = all.find(
			(node) => node.name === 'Field' && textOf(node) === '8033',
		);
		if (filter) {
			filter.control = 'input';
			filter.label = 'Filter by team';
			filter.inputKey = 'search:scouting.matches';
			filter.value = '8033';
		}
	}
	if (route === 'scouting.matches' || route === 'scouting.matches.team') {
		const body = all.find((node) => node.name === 'Body');
		if (body)
			body.children.push({
				tag: 'div',
				name: 'Schedule empty state',
				style: 'width:100%',
				children: [],
				reviewMatchEmpty: true,
			});
	}
	if (route.startsWith('scouting.matches')) {
		if (route.endsWith('.empty') || route.endsWith('.no-results'))
			named(
				'lucide/refresh-ccw',
				{ type: 'matches.reset' },
				'Refresh match schedule',
			);
		for (const node of all.filter((node) =>
			/^Qualification \d+/.test(node.name),
		)) {
			const match =
				textOf(node).match(/^Qualification (\d+)/)?.[1] ??
				node.name.match(/^Qualification (\d+)/)?.[1];
			if (match)
				mark(
					node,
					open(
						/SCOUTED|COMPLETE|FINAL/i.test(textOf(node))
							? 'match.post.blue'
							: 'match.pre.blue',
						{ match },
					),
					`Qualification ${match}`,
				);
		}
	}
	if (route.startsWith('match.')) {
		const phase = route.startsWith('match.pre') ? 'pre' : 'post';
		for (const tab of all.filter((node) => node.name === 'Tab')) {
			const title = textOf(tab);
			if (title === 'Red' || title === 'Blue')
				mark(
					tab,
					open(`match.${phase}.${title.toLowerCase()}` as RouteName),
					title,
				);
			else if (['Win', 'Tie', 'Loss'].includes(title)) {
				mark(tab, { type: 'match.prediction', choice: title }, title);
				tab.reviewTab = 'prediction';
			}
		}
		const topBar = all.find((node) => node.name === 'TopBar');
		const title =
			topBar &&
			nodes(topBar).find(
				(node) => node.tag === 'p' && /QM\d+/.test(textOf(node)),
			);
		if (title) title.reviewText = 'match-title';
		if (route === 'match.post.blue' || route === 'match.post.reports') {
			const row = elements.find(
				(node) =>
					/^114 5 reports .+ 134$/.test(textOf(node)) &&
					node.children.length > 1,
			);
			if (row)
				mark(
					row,
					open(
						route === 'match.post.blue'
							? 'match.post.reports'
							: 'match.post.blue',
					),
					'Reports for 114',
				);
			for (const row of all.filter(
				(node) =>
					/^Alan X Team 8033 132$/.test(textOf(node)) &&
					node.children.length > 1,
			))
				mark(row, open('raw.overview'), 'Open raw report by Alan X');
		}
	}
	if (route === 'lookup.match-detail') {
		const group = 'lookup.roles';
		const roles = all.filter((node) => node.name === 'Chip').map(textOf);
		for (const node of all) {
			if (node.name === 'Chip') {
				const role = textOf(node);
				node.filter = { group, value: role };
				mark(node, { type: 'scouting.filter', group, value: role }, role);
			} else if (
				node.children.some(
					(child) => typeof child !== 'string' && child.name === 'Chevron',
				)
			) {
				const description = textOf(node);
				const match = /^Qualifier (\d+)/.exec(description)?.[1];
				if (!match) continue;
				node.reviewRoles = roles.filter((role) => description.includes(role));
				mark(node, open('raw.overview', { match }), description);
			}
		}
	}

	if (route === 'lookup.data-metrics')
		action('Scoring', open('lookup.scoring-detail'));
	if (route === 'lookup.data-breakdowns')
		action('Roles', open('lookup.match-detail'));
	if (route.startsWith('lookup.')) {
		const picker = all.find(
			(node) =>
				node.name === 'Field' &&
				/^(Lovat Match Scouting|DCMP Pit Scouting)/.test(textOf(node)),
		);
		if (picker) {
			picker.reviewLookupSource = textOf(picker).startsWith('Lovat')
				? 'lovat'
				: 'custom';
			picker.control = undefined;
		}
		for (const tab of all.filter((node) => node.name === 'Tab')) {
			const title = textOf(tab) as keyof typeof lookupNavigation;
			if (lookupNavigation[title])
				mark(tab, open(lookupNavigation[title]), title);
		}
	}
}
