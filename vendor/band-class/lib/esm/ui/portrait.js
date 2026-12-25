/**
 * Band Class — a picture of the whole class at their desks, for what shows a
 * preview of a link (an exported copy's): 1200 × 630, as those like it.
 */
import { layoutClass } from './art/classroom';
import { musicOf } from './art/stage';
import { artIdOf } from './format';
import { albumArtUrl } from './media';
import { Stills } from './painter';
import { accentsOf, paletteFromArt } from './palette';
import { heardOf } from './shot';
/** Screen pixels to one of the picture's. */
const SCALE = 2;
const FRAME = { w: 600, h: 315, top: 0 };
const SHOT = { kind: 'class', music: heardOf(musicOf(null, 0)), poked: {}, song: null, hovered: null, cursor: null };
/** Everyone with a place in the room, as they sit there (ClassroomPage.tsx). */
export function posed(view, students) {
    const { guests, seated } = placed(view);
    return {
        setting: {
            kind: 'class', frame: FRAME, hour: 'day', accents: accentsOf(students.map((s) => s.palette)), flipped: {},
            title: view.state.title || view.default_title, students, seats: layoutClass(seated.map((m) => m.id), guests.map((m) => m.id), FRAME),
        },
        shot: SHOT,
    };
}
const placed = ({ members }) => ({
    guests: members.filter((m) => m.kind === 'guest'),
    seated: members.filter((m) => m.kind === 'era' || m.kind === 'junior' || (m.kind === 'interlude' && !!m.cast)),
});
export async function classPicture(view) {
    const { guests, seated } = placed(view);
    const students = await Promise.all([...guests, ...seated].map(async (m) => {
        const art = artIdOf(m);
        return { id: m.id, character: m.character, palette: await paletteFromArt(art ? albumArtUrl(art) : null, m.id) };
    }));
    const stills = new Stills();
    try {
        const { setting, shot } = posed(view, students);
        const px = await stills.paint(setting, shot);
        if (!px)
            return null;
        const small = document.createElement('canvas');
        [small.width, small.height] = [px.w, px.h];
        const big = document.createElement('canvas');
        [big.width, big.height] = [px.w * SCALE, px.h * SCALE];
        const [a, b] = [small.getContext('2d'), big.getContext('2d')];
        if (!a || !b)
            return null;
        const data = a.createImageData(px.w, px.h);
        data.data.set(px.data);
        a.putImageData(data, 0, 0);
        b.imageSmoothingEnabled = false;
        b.drawImage(small, 0, 0, big.width, big.height);
        return await new Promise((done) => big.toBlob(done, 'image/png'));
    }
    finally {
        stills.end();
    }
}
