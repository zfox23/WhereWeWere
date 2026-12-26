/** Band Class — a room that's nobody's: nothing in it but what belongs there. */
import { defaultCharacter } from '../core/state';
/** (Somebody with drums needs no stand or amp beside them.) */
export const publicRoom = (kit) => ({ ...defaultCharacter(kit), instrument: 'drums', scene: { kit, modifiers: ['clear', 'natural'] } });
