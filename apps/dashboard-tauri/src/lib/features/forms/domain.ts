import {
	emptyQuestion,
	type QuestionDraft,
	validateQuestion,
} from '#lib/features/questions/model.ts';
export type FormKind = 'team' | 'match' | 'alliance';
export type FormQuestion = QuestionDraft & { id: string };
export interface FormResponse {
	id: string;
	formId: string;
	version: number;
	team: number | null;
	match: string | null;
	alliance: 'red' | 'blue' | null;
	scouter: string;
	receivedAt: string;
	answers: Record<string, string | number | string[] | null>;
	voided?: boolean;
	questions: FormQuestion[];
}
export interface FormDefinition {
	id: string;
	name: string;
	description: string;
	target: FormKind;
	owner: string;
	questions: FormQuestion[];
	version: number;
	acceptResponses: boolean;
	committed: boolean;
	responses: FormResponse[];
	eligibleScouterIds?: string[];
	assignments: Record<string, string[]>;
	shifts: FormShift[];
	local?: boolean;
}
export interface FormShift {
	id: string;
	name: string;
	level: 'qualification' | 'elimination';
	start: number;
	end: number;
	slots: Record<string, string[]>;
}
export interface FormTemplate {
	id: string;
	name: string;
	target: FormKind;
	creator: string;
	version: number;
	questions: FormQuestion[];
}
export const formTargets: { value: FormKind; label: string; hint: string }[] = [
	{ value: 'team', label: 'Team', hint: 'Typically used for pit scouting' },
	{
		value: 'match',
		label: 'Team in a match',
		hint: 'For observations about a single robot during a single match',
	},
	{
		value: 'alliance',
		label: 'Alliance in a match',
		hint: 'For observations about an alliance during a single match',
	},
];
export function sampleQuestions(): FormQuestion[] {
	return [
		{
			...emptyQuestion(),
			id: 'electrical',
			kind: 'Rating',
			title: 'Rate their electrical reliability',
			minimum: 1,
			maximum: 10,
			required: true,
		},
		{
			...emptyQuestion(),
			id: 'photo',
			kind: 'Photo',
			title: 'Photo of their electrical',
			maxPhotos: 3,
		},
		{
			...emptyQuestion(),
			id: 'broken',
			kind: 'Single select',
			title: 'Have they broken so far?',
			options: [
				{ id: 'yes', label: 'Yes', hint: '' },
				{ id: 'no', label: 'No', hint: '' },
			],
		},
		{
			...emptyQuestion(),
			id: 'parts',
			kind: 'Multiple Select',
			title: 'What parts of their robot have broken?',
			maximum: 3,
			options: [
				{ id: 'drive', label: 'Drivetrain', hint: '' },
				{ id: 'intake', label: 'Intake', hint: '' },
				{ id: 'electrical', label: 'Electrical', hint: '' },
			],
		},
		{
			...emptyQuestion(),
			id: 'notes',
			kind: 'Short Answer Text',
			title: 'Notes',
			hint: 'Describe what you observed.',
		},
	];
}
export function validateDefinition(
	form: FormDefinition,
	questions: FormQuestion[],
): string | null {
	if (form.committed && !questions.length)
		return 'Keep at least one question in a published definition.';
	for (const question of questions)
		if (Object.keys(validateQuestion(question)).length)
			return 'Review the invalid question configuration before saving.';
	if (new Set(questions.map((q) => q.id)).size !== questions.length)
		return 'Questions must have unique identities.';
	return null;
}
export function validateShifts(
	shifts: FormShift[],
	target: FormKind,
): string | null {
	const stations =
		target === 'alliance'
			? ['red', 'blue']
			: ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'];
	for (const shift of shifts) {
		if (
			!Number.isInteger(shift.start) ||
			!Number.isInteger(shift.end) ||
			shift.start < 1 ||
			shift.end < shift.start
		)
			return 'Enter a valid inclusive match range.';
		const seen = new Set<string>();
		for (const station of stations)
			for (const person of shift.slots[station] ?? []) {
				if (seen.has(person))
					return 'A scouter cannot cover two stations in the same shift.';
				seen.add(person);
			}
	}
	for (let i = 0; i < shifts.length; i++)
		for (let j = i + 1; j < shifts.length; j++)
			if (
				shifts[i].level === shifts[j].level &&
				shifts[i].start <= shifts[j].end &&
				shifts[j].start <= shifts[i].end
			)
				return 'Shift ranges cannot overlap.';
	return null;
}
export const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
