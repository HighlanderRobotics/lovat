// Figma’s static example only. This module has no reference to the API or saved workspace state.
const rows = [
	[114, 'Eaglestrike', 98, 32, 61, 86, 18, 'Captain · A1'],
	[5940, 'BREAD', 94, 29, 57, 81, 20, 'Captain · A3'],
	[8033, 'Highlander Robotics', 89, 24, 54, 93, 21, 'Picked · A1'],
	[7426, 'Pair of Dice Robotics', 86, 25, 50, 79, 16, 'Available'],
	[254, 'The Cheesy Poofs', 84, 31, 59, 70, 19, 'Captain · A4'],
	[1678, 'Citrus Circuits', 82, 30, 48, 91, 17, 'Available'],
	[973, 'Greypods', 81, 26, 51, 83, 16, 'Picked · A2'],
	[1323, 'MadTown Robotics', 79, 23, 50, 78, 15, 'Captain · A6'],
	[971, 'Spartan Robotics', 78, 21, 43, 88, 14, 'Available'],
	[4904, 'Bot-Provoking', 76, 24, 40, 72, 13, 'Available'],
	[604, 'Quixilver', 73, 22, 42, 68, 13, 'Available'],
	[6822, 'The Shishkabots', 70, 18, 39, 75, 12, 'Captain · A8'],
	[5104, 'BreakerBots', 69, 15, 37, 70, 12, 'Crossed off'],
	[1690, 'Orbit', 68, 24, 51, 72, 15, 'Captain · A2'],
] as const;
export const demoRankings = rows.map(
	([team, name, score, auto, teleop, climb, reports, status], index) => ({
		rank: index + 1,
		team,
		name,
		score,
		auto,
		teleop,
		climb,
		reports,
		status,
	}),
);
export const demoAlliancePicks: readonly {
	alliance: number;
	captain: number;
	pick?: number;
}[] = [
	{ alliance: 1, captain: 114, pick: 8033 },
	{ alliance: 2, captain: 1690, pick: 973 },
	{ alliance: 3, captain: 5940 },
	{ alliance: 4, captain: 254 },
	{ alliance: 5, captain: 4414 },
	{ alliance: 6, captain: 1323 },
	{ alliance: 7, captain: 846 },
	{ alliance: 8, captain: 6822 },
];
