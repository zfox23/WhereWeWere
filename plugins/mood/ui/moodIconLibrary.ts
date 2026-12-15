/**
 * The icons a mood can wear, per icon pack. Emoji moods take any emoji (the
 * suggestions are a starting point); the "Rounded" and "Nature" packs pick
 * from curated sets of line icons, stored by name (mood_options.icon_lucide /
 * icon_nature). A name not in the set (e.g. from a newer version) falls back
 * to the level's default icon.
 */

import type { LucideIcon } from 'lucide-react';
import {
  // Rounded: faces, feelings, energy, body, people, things
  Frown, Annoyed, Meh, Smile, Laugh, SmilePlus, Angry, Skull, Ghost, Drama,
  Heart, HeartCrack, HeartHandshake, HeartPulse, HandHeart, Handshake, ThumbsUp, ThumbsDown,
  Star, Sparkles, PartyPopper, Trophy, Crown, Gem, Gift, Cake, Rocket, Target, Lightbulb,
  Zap, Flame, Battery, BatteryLow, BatteryMedium, BatteryFull, Hourglass, Clock, Bomb, Bug,
  Coffee, Bed, Brain, Activity, Pill, Stethoscope, Bandage, Thermometer, Eye, EyeOff, Ear,
  Users, User, UserX, Baby, Dog, Cat, Music, Headphones, Gamepad2, Dumbbell, Bike, Pizza,
  Wine, Beer, Shield, ShieldAlert, TriangleAlert, Ban, CircleCheck, CircleX, Anchor, Compass,
  Feather, Puzzle, Hand, Glasses, Briefcase, BookOpen, Tv, Plane, House, Swords,
  // Nature: weather, sky, plants, animals, land and water
  CloudRain, Cloud, CloudSun, Sun, Rainbow, CloudLightning, CloudDrizzle, CloudFog, CloudHail,
  CloudSnow, CloudMoon, CloudSunRain, CloudMoonRain, CloudRainWind, Cloudy, Snowflake, Wind,
  Tornado, Haze, Sunrise, Sunset, SunDim, SunMedium, SunSnow, Moon, MoonStar, Sparkle, Umbrella,
  Droplet, Droplets, Waves, ThermometerSun, ThermometerSnowflake, Leaf, Sprout, Flower, Flower2,
  Clover, TreePine, TreeDeciduous, Trees, Mountain, MountainSnow, Shell, Bird, Fish, Snail,
  Rabbit, Squirrel, Turtle, Earth, Orbit, Wheat, Cherry, Citrus,
} from 'lucide-react';

export type MoodIconPack = 'emoji' | 'lucide' | 'nature';

export const MOOD_ICON_PACKS: { value: MoodIconPack; label: string }[] = [
  { value: 'emoji', label: 'Emoji' },
  { value: 'lucide', label: 'Rounded' },
  { value: 'nature', label: 'Nature' },
];

export function normalizePack(pack: unknown): MoodIconPack {
  return pack === 'lucide' || pack === 'nature' ? pack : 'emoji';
}

/** Each level's default icon per pack (index = level). */
export const DEFAULT_EMOJI = ['', '😢', '😕', '😐', '🙂', '😄'];
export const DEFAULT_LUCIDE = ['', 'Frown', 'Annoyed', 'Meh', 'Smile', 'Laugh'];
export const DEFAULT_NATURE = ['', 'CloudRain', 'Cloud', 'CloudSun', 'Sun', 'Rainbow'];

export const ROUNDED_ICONS: Record<string, LucideIcon> = {
  Frown, Annoyed, Meh, Smile, Laugh, SmilePlus, Angry, Skull, Ghost, Drama,
  Heart, HeartCrack, HeartHandshake, HeartPulse, HandHeart, Handshake, ThumbsUp, ThumbsDown,
  Star, Sparkles, PartyPopper, Trophy, Crown, Gem, Gift, Cake, Rocket, Target, Lightbulb,
  Zap, Flame, Battery, BatteryLow, BatteryMedium, BatteryFull, Hourglass, Clock, Bomb, Bug,
  Coffee, Bed, Brain, Activity, Pill, Stethoscope, Bandage, Thermometer, Eye, EyeOff, Ear,
  Users, User, UserX, Baby, Dog, Cat, Music, Headphones, Gamepad2, Dumbbell, Bike, Pizza,
  Wine, Beer, Shield, ShieldAlert, TriangleAlert, Ban, CircleCheck, CircleX, Anchor, Compass,
  Feather, Puzzle, Hand, Glasses, Briefcase, BookOpen, Tv, Plane, House, Swords,
};

export const NATURE_ICONS: Record<string, LucideIcon> = {
  CloudRain, Cloud, CloudSun, Sun, Rainbow, CloudLightning, CloudDrizzle, CloudFog, CloudHail,
  CloudSnow, CloudMoon, CloudSunRain, CloudMoonRain, CloudRainWind, Cloudy, Snowflake, Wind,
  Tornado, Haze, Sunrise, Sunset, SunDim, SunMedium, SunSnow, Moon, MoonStar, Sparkle, Umbrella,
  Droplet, Droplets, Waves, ThermometerSun, ThermometerSnowflake, Flame, Zap, Leaf, Sprout, Flower,
  Flower2, Clover, TreePine, TreeDeciduous, Trees, Mountain, MountainSnow, Shell, Feather, Bird,
  Fish, Snail, Rabbit, Squirrel, Turtle, Earth, Orbit, Wheat, Cherry, Citrus, Star,
};

export const EMOJI_SUGGESTIONS = [
  '😢', '😕', '😐', '🙂', '😄', '😭', '😞', '😔', '😟', '😣', '😩', '😫', '😤', '😠', '😡', '🤬',
  '😰', '😨', '😱', '😬', '😓', '🥺', '🥹', '😶', '😑', '🙃', '😏', '😌', '😊', '😃', '😁', '🤩',
  '🥰', '😍', '😎', '🤗', '🥳', '😴', '🥱', '🤒', '🤕', '🤢', '🤯', '😵‍💫', '🫠', '🫥', '🤔', '🧘',
  '💪', '🙏', '❤️', '💔', '✨', '🔥', '⚡', '🌧️', '☁️', '⛅', '☀️', '🌈', '🌙', '⭐', '🌱', '🌊',
];

/** The component for a line-icon name in a pack, or the level's default. */
export function lineIconFor(pack: 'lucide' | 'nature', name: string | null | undefined, level: number): LucideIcon | null {
  const set = pack === 'nature' ? NATURE_ICONS : ROUNDED_ICONS;
  const defaults = pack === 'nature' ? DEFAULT_NATURE : DEFAULT_LUCIDE;
  return (name && set[name]) || set[defaults[level]] || null;
}
