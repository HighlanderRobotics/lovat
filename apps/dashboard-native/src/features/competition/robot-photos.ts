import type { ImageSource } from 'expo-image';

const photos: Record<string, Record<number, ImageSource | number>> = {
  '2026casnf': {
    114: require('../../../assets/robot-photos/2026/teams-under-5000/2026-114.jpg'),
    253: require('../../../assets/robot-photos/2026/teams-under-5000/2026-253.jpg'),
    649: require('../../../assets/robot-photos/2026/teams-under-5000/2026-649.jpg'),
    840: require('../../../assets/robot-photos/2026/teams-under-5000/2026-840.jpg'),
    841: require('../../../assets/robot-photos/2026/teams-under-5000/2026-841.jpg'),
    1323: require('../../../assets/robot-photos/2026/teams-under-5000/2026-1323.jpg'),
    3970: require('../../../assets/robot-photos/2026/teams-under-5000/2026-3970.jpg'),
    4904: require('../../../assets/robot-photos/2026/teams-under-5000/2026-4904.jpg'),
    5104: require('../../../assets/robot-photos/2026/teams-5000-plus/2026-5104.jpg'),
    5171: require('../../../assets/robot-photos/2026/teams-5000-plus/2026-5171.jpg'),
    5507: require('../../../assets/robot-photos/2026/teams-5000-plus/2026-5507.jpg'),
    5700: require('../../../assets/robot-photos/2026/teams-5000-plus/2026-5700.jpg'),
    5940: require('../../../assets/robot-photos/2026/teams-5000-plus/2026-5940.jpg'),
    7667: require('../../../assets/robot-photos/2026/teams-5000-plus/2026-7667.jpg'),
    8016: require('../../../assets/robot-photos/2026/teams-5000-plus/2026-8016.jpg'),
    8033: require('../../../assets/robot-photos/2026/teams-5000-plus/2026-8033.jpg'),
  },
  '2026nvlv': { 7426: require('../../../assets/robot-photos/2026/teams-5000-plus/2026-7426.jpg') },
};

export function robotPhoto(event: string | undefined, team: number) {
  return event ? photos[event]?.[team] : undefined;
}
