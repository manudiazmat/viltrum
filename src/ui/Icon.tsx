import {
  Activity,
  ChevronsUp,
  Compass,
  Dumbbell,
  Footprints,
  HandFist,
  Heart,
  Leaf,
  Moon,
  Mountain,
  PersonArmsSpread,
  PersonCycling,
  PersonRunning,
  PersonWalking,
  Route,
  Star,
  StretchHorizontal,
  Target,
  WavesHorizontal,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import type { IconName } from '../domain/sports';

const MAP: Record<IconName, LucideIcon> = {
  dumbbell: Dumbbell,
  boxing: HandFist,
  run: PersonRunning,
  walk: PersonWalking,
  mountain: Mountain,
  bike: PersonCycling,
  route: Route,
  compass: Compass,
  treadmill: Footprints,
  rower: WavesHorizontal,
  stairs: ChevronsUp,
  zap: Zap,
  heart: Heart,
  stretch: StretchHorizontal,
  yoga: PersonArmsSpread,
  wind: Wind,
  leaf: Leaf,
  moon: Moon,
  star: Star,
  target: Target,
  activity: Activity,
};

export const ICON_CHOICES: IconName[] = ['star', 'target', 'activity', 'zap', 'heart', 'mountain', 'compass', 'route', 'wind', 'leaf', 'dumbbell', 'boxing'];

export function SportIcon({ name, size = 20, color, strokeWidth = 1.75 }: { name: IconName | string; size?: number; color: string; strokeWidth?: number }) {
  const Cmp = MAP[name as IconName] ?? Activity;
  return <Cmp size={size} color={color} strokeWidth={strokeWidth} />;
}
