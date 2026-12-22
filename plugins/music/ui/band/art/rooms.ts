/** Band Class art — every room there is, and a student's own: the room, their props, weather and light. */

import type { Character } from '../../../band/state';
import { arcade, carnival, festival, space, stage } from './shows';
import { bedroom, cafe, diner, library, studio } from './homes';
import { beach, forest, garden, observatory } from './outdoors';
import { cabin } from './cabin';
import { club } from './club';
import { desert } from './desert';
import { harbor, lighthouse, subway, train } from './travels';
import { dressRoom } from './props';
import { rooftop } from './rooftop';
import type { Palette } from './figure';
import { buildRoom, timeOf, type Frame, type Room, type RoomArt, type Visit } from './stage';

export const ROOMS: Record<string, RoomArt> = {
  bedroom, rooftop, beach, forest, cafe, train, stage, observatory, cabin, desert, library, garden, subway, lighthouse, diner, harbor, club, arcade, festival, studio, carnival, space,
};

export function roomFor(c: Character, pal: Palette, seed: number, frame?: Frame, visit?: Visit): Room {
  return buildRoom(ROOMS[c.scene.kit] ?? bedroom, timeOf(c, visit), pal, seed, frame, visit, (ctx) => dressRoom(ctx, c));
}
