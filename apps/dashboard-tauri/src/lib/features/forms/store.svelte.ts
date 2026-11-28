const defaultName = 'DCMP Break Scouting';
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
			description: '',
			acceptResponses: true,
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
