const defaultName = 'DCMP Break Scouting';
const referenceDescription =
	'Lorem ipsum dolor sit amet consectetur adipiscing elit. Libero lorem est accusamus omnis quas dignissimos. Adipiscing placeat voluptas consequatur illum in ducimus eos deserunt dolores est. Molestias accusamus quo nulla cillum dolorem eu aliqua quas sed nulla maxime.';
export class FormsStore {
	formId = $state(defaultName);
	deleted = $state<Record<string, boolean>>({});
	configurations = $state<
		Record<
			string,
			{ name: string; description: string; acceptResponses: boolean }
		>
	>({
		[defaultName]: {
			name: defaultName,
			description: referenceDescription,
			acceptResponses: false,
		},
	});
	get settings() {
		return this.configurations[this.formId];
	}
	select(name: string) {
		this.configurations[name] ??= {
			name,
			description: '',
			acceptResponses: true,
		};
		this.formId = name;
	}

	formKind = $state<'team' | 'match' | 'alliance'>('team');
	formTab = $state<string>();
}
