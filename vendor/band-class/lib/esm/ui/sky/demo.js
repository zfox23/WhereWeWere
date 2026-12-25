/**
 * Band Class — a Search Constellation that's nobody's: for whoever hasn't one
 * of their own, and for anybody looking at somebody else's class. Every
 * search in it is made up here, the same for everyone. Nothing about whoever's
 * class it is goes into it, not even whether they've a sky of their own.
 */
import { CLOUDS, layOut } from '../../core';
import { seededHash } from '../../core/hash';
const DAY = 86_400_000;
const FROM = Date.UTC(2012, 2, 4);
const TO = Date.UTC(2025, 10, 20);
const own = (s, n) => (seededHash(s, n) >>> 0) / 2 ** 32;
const MADE = [
    { name: 'Keeping Plants Alive', about: 'Mostly questions asked too late.', n: 210, peaks: [[2020, 1.2], [2023, 1]], topics: [
            [['why is my {} drooping', 'why is my {} turning yellow', '{} brown tips', 'how often to water {}', 'is my {} dead'], ['fern', 'monstera', 'basil', 'peace lily', 'fiddle leaf fig', 'snake plant', 'orchid']],
            [['do {} need direct sun', 'can {} grow indoors', 'when to plant {}', '{} from seed how long'], ['tomatoes', 'sunflowers', 'strawberries', 'chillies', 'sweet peas']],
            [['tiny flies in plant soil', 'white fuzz on soil', 'are coffee grounds good for plants', 'repotting without killing it', 'do plants like music']],
        ] },
    { name: 'Dinner in Twenty Minutes', about: 'What to do with what’s left in the fridge.', n: 260, peaks: [[2013, 2], [2020, 1.5], [2024, 2]], topics: [
            [['what to make with {}', '{} recipe easy', 'how long does {} last in fridge', 'can you freeze {}', '{} soup'], ['half a cabbage', 'leftover rice', 'too many eggs', 'chickpeas', 'one leek', 'cooked chicken', 'stale bread']],
            [['substitute for {}', 'where is {} in the supermarket', 'what is {} for'], ['buttermilk', 'cumin', 'shallots', 'self raising flour', 'fish sauce']],
            [['sourdough starter smells like paint', 'why is my bread flat', 'dough too sticky', 'how to tell if bread is done', 'bread machine or oven']],
        ] },
    { name: 'Learning the Guitar', about: 'One winter of it, and then again nine years on.', n: 190, peaks: [[2014, 0.7], [2023, 1.3]], topics: [
            [['{} chord finger position', 'how to play {} chord without buzzing', '{} chord easy version'], ['f', 'b minor', 'g', 'c', 'f sharp']],
            [[['songs with only {} chords'], ['3', '4', '2']], [['easy songs for {} beginners', 'guitar for {} beginners'], ['older', 'left handed', 'impatient', 'total']], [['how to change chords faster', 'fingerpicking for beginners', 'strumming patterns that aren’t boring']]],
            [['how to tune a guitar by ear', 'how often to change strings', 'sore fingertips guitar how long', 'is my guitar action too high', 'capo what is it for']],
        ] },
    { name: 'Is This Normal', about: 'Asked between midnight and three.', n: 170, peaks: [[2016, 3], [2022, 3]], topics: [
            [['why do i {}', 'is it normal to {}', 'does everyone {}'], ['wake up at 3am', 'hear my heartbeat in my ear', 'sneeze in the sun', 'forget why i walked into a room', 'talk to myself', 'hate the sound of chewing']],
            [['is it too late to {}', 'how old is too old to {}'], ['learn piano', 'change career', 'start running', 'learn to swim', 'make new friends']],
        ] },
    { name: 'Lisbon, That Spring', about: 'Two months of planning for nine days.', n: 160, peaks: [[2018.2, 0.35]], topics: [
            [['{} lisbon', 'best {} lisbon', '{} lisbon open sunday'], ['custard tarts', 'viewpoints', 'fado', 'tile museum', 'record shops', 'rooftop bar']],
            [['lisbon to {} train', 'is {} worth a day trip'], ['sintra', 'porto', 'cascais', 'evora']],
            [['how to say {} in portuguese'], ['thank you', 'the bill please', 'delicious', 'sorry i am lost']],
        ] },
    { name: 'The Move', about: 'Boxes, deposits and one very large sofa.', n: 150, peaks: [[2015.6, 0.3], [2019.4, 0.4]], topics: [
            [['how to {}', 'cheapest way to {}'], ['move a sofa downstairs', 'fill nail holes', 'send books', 'pack plates', 'get rid of a mattress', 'clean an oven']],
            [['what size {} for small room', 'second hand {} near me'], ['rug', 'desk', 'bookshelf', 'dining table']],
            [['change of address checklist', 'how much is a van for a day', 'why does new flat smell', 'how to meet your neighbours']],
        ] },
    { name: 'Words on the Tip of the Tongue', about: 'Things nearly remembered.', n: 180, peaks: [[2013, 4], [2021, 4]], topics: [
            [[['word for {}', 'what do you call {}'], ['someone who is always early', 'the smell after rain', 'the day after a party', 'light through leaves', 'a fear of phone calls']], [['what is it called when {}', 'is there a word for when {}'], ['you miss a place you never lived', 'a song is stuck in your head', 'a word stops looking like a word', 'you think of the answer too late']]],
            [[['how to spell {}'], ['necessary', 'rhythm', 'accommodate', 'conscience', 'broccoli']], [['{} which is right', '{} difference'], ['affect or effect', 'practice or practise', 'fewer or less', 'lay or lie']]],
        ] },
    { name: 'Who Was That In', about: 'Paused halfway through, every time.', n: 200, peaks: [[2017, 2.5], [2021, 1.5]], topics: [
            [['film where {}', 'which film is it where {}'], ['a lighthouse keeper goes mad', 'two people meet on a train', 'the dog waits at the station', 'they rob the same bank twice', 'everyone sings in the rain', 'the house is bigger inside']],
            [[['song from the {}', 'song in the {}'], ['car advert with the snow', 'end of that film', 'last scene at the airport', 'cafe with the saxophone']], [['song that goes {}'], ['da da dum dum', 'oh oh oh in the middle', 'something something tonight', 'doo doo doo and then stops']]],
            [['what else was he in', 'is it based on a true story', 'how does it end explained', 'is there a second season']],
        ] },
    { name: 'Running, Briefly', about: 'Couch to somewhere.', n: 150, peaks: [[2016.3, 0.5], [2021.4, 0.6]], topics: [
            [[['how to {}'], ['breathe while running', 'run without stopping', 'run slower', 'stop a stitch']], [['why do my {} hurt after running'], ['shins', 'knees', 'feet', 'hips']]],
            [[['{} plan', '{} plan for busy people'], ['first 10k', 'half marathon', 'couch to 5k']], [['is {} a good time for 5k'], ['40 minutes', '35 minutes', '30 minutes']]],
            [['is it ok to run every day', 'running in rain tips', 'what to eat before a race', 'running playlist fast']],
        ] },
    { name: 'Small Repairs', about: 'With a butter knife, in most cases.', n: 170, peaks: [[2019.8, 2], [2024, 1.5]], topics: [
            [['{} making a noise', 'how to fix {}', '{} won’t turn on', '{} leaking'], ['fridge', 'dripping tap', 'washing machine', 'boiler', 'oven light', 'laptop fan']],
            [[['how to get {} out of carpet', 'how to get {} out of a shirt'], ['candle wax', 'red wine', 'ink', 'gum', 'coffee']], [['how to get a stuck screw out', 'what glue for a mug handle', 'why does the light switch buzz', 'squeaky door butter or oil']]],
        ] },
    { name: 'The Cat', about: 'Began the week she moved in.', n: 190, peaks: [[2019.2, 0.6], [2022, 3]], topics: [
            [['why does my cat {}', 'cat {} meaning'], ['stare at the wall', 'knock things off tables', 'sleep on my head', 'bring me socks', 'scream at night', 'sit in the sink']],
            [[['can cats eat {}', 'cat ate {}'], ['cheese', 'tuna', 'toast', 'blueberries', 'a hair tie']], [['are {} safe for cats'], ['lilies', 'ferns', 'tulips', 'candles']]],
            [['how to get a cat in a carrier', 'cat names that aren’t silly', 'do cats like music', 'how to apologise to a cat']],
        ] },
    { name: 'Up There', about: 'What that bright thing was.', n: 140, peaks: [[2017.6, 0.8], [2020.6, 0.5], [2024.3, 0.5]], topics: [
            [['bright {} in sky tonight', 'what is the {} next to the moon'], ['star', 'planet', 'orange light', 'moving light']],
            [['when is the next {}', 'can i see the {} from here'], ['meteor shower', 'eclipse', 'full moon', 'northern lights', 'space station']],
            [['how far is the moon in songs', 'why is the sky dark at night', 'what does space smell like', 'how many stars can you see']],
        ] },
    { name: 'Letters I Had to Write', about: 'First lines, looked up and then not used.', n: 130, peaks: [[2015, 1.5], [2020, 2]], topics: [
            [['how to start a {}', 'what to write in a {}', '{} example short'], ['cover letter', 'thank you card', 'wedding speech', 'leaving card', 'complaint letter', 'letter to an old friend']],
            [['polite way to say {}', 'how to say {} in an email'], ['no', 'hurry up', 'i forgot', 'you were right', 'this could have been a message']],
        ] },
    { name: 'New Parents, Night Shift', about: 'One thumb, in the dark.', n: 180, peaks: [[2022.5, 0.7]], topics: [
            [[['baby {} normal'], ['hiccups', 'grunting in sleep', 'cross eyed', 'hates the bath', 'only sleeps on me']], [['when do babies {}'], ['smile', 'sleep through', 'roll over', 'laugh', 'know their name']]],
            [[['white noise {} hours'], ['8', '10', '12']], [['lullabies that aren’t annoying', 'how to put baby down without waking', 'how to hold a coffee and a baby', 'is it tuesday']]],
        ] },
];
/** Searches that belong with nothing. */
const STRAYS = ['how tall is a giraffe’s neck', 'time in tokyo', 'why are they called blueprints', 'calculator', 'who invented tuesday', 'do fish sleep', 'how many teaspoons in a bathtub', 'weather', 'can you hear snow', 'longest word with no vowels', 'what year is it in chess', 'how loud is a whisper', 'do penguins have knees', 'why is a pound sign l', 'flag with a dragon', 'how to fold a fitted sheet', 'which way is north', 'oldest shop in the world', 'do ants get tired', 'is a tomato a fruit', 'coin flip', 'how long is a moment'];
/** What anybody sitting there might say. They know no more of whose it is than we do. */
const LINES = [
    ['Somebody asked if it’s too late to learn piano. More than once. It isn’t.', 'Is This Normal'],
    ['Look how bright that one got, and then nothing. That’s a whole holiday.', 'Lisbon, That Spring'],
    ['They looked up F sharp and then didn’t play for nine years.', 'Learning the Guitar'],
    ['All of those are the same fern.', 'Keeping Plants Alive'],
    ['You can tell when the cat moved in.', 'The Cat'],
    ['Those were all typed with one thumb.', 'New Parents, Night Shift'],
    ['Everybody has one word they look up forever.', 'Words on the Tip of the Tongue'],
    ['The ones on their own are my favourites. Nobody knows what those were for.', null],
    ['It’s quieter than the band room up here.', null],
    ['Drag the ends of that strip about. It’s like watching somebody grow up.', null],
];
const fill = (ask, words, key) => {
    let n = 0;
    return ask.replace(/\{\}/g, () => words?.[Math.floor(own(`${key}|${n++}`, 3) * words.length)] ?? '');
};
const YEAR = 365.25 * DAY;
const inYear = (y) => Date.UTC(2000, 0, 1) + (y - 2000) * YEAR;
let made = null;
/** The sky itself: worked out once, and always the same. */
export function demoSky() {
    if (made)
        return made;
    const places = layOut(MADE.map((g) => g.n), 7);
    const groups = MADE.map((g, i) => ({ id: `d${i}`, name: g.name, about: g.about, colour: CLOUDS[i % CLOUDS.length], hidden: false, ...places[i] }));
    const topics = [];
    const stars = [];
    MADE.forEach((g, i) => {
        const first = topics.length;
        g.topics.forEach((_, t) => topics.push({ group: groups[i].id, angle: (t / g.topics.length) * Math.PI * 2 + own(g.name, 1) * 6, spread: 1.7 }));
        for (let k = 0; k < g.n; k++) {
            const id = `demo-${i}-${k}`;
            const t = Math.floor(own(id, 1) * g.topics.length);
            const ways = g.topics[t];
            const [asks, words] = (Array.isArray(ways[0]) && Array.isArray(ways[0][0]) ? ways[Math.floor(own(id, 12) * ways.length)] : ways);
            // Most of them when it mattered, thinning out to either side; a few at any time.
            const [year, long] = g.peaks[Math.floor(own(id, 2) * g.peaks.length)];
            const bell = (own(id, 4) + own(id, 5) + own(id, 6)) / 1.5 - 1;
            const at = own(id, 7) < 0.1 ? FROM + own(id, 8) * (TO - FROM) : inYear(year + bell * long);
            stars.push({ id, text: fill(asks[Math.floor(own(id, 9) * asks.length)], words, id), at: Math.max(FROM, Math.min(TO, at)), topic: first + t, near: Math.round(255 * own(id, 10) ** 0.8) });
        }
    });
    for (let k = 0; k < 190; k++) {
        const id = `demo-x-${k}`;
        stars.push({ id, text: STRAYS[Math.floor(own(id, 1) * STRAYS.length)], at: FROM + own(id, 2) * (TO - FROM), topic: -1, near: 0 });
    }
    stars.sort((a, b) => a.at - b.at);
    const anchors = topics.flatMap((_, t) => {
        const mine = stars.map((s, i) => ({ i, s })).filter((x) => x.s.topic === t).sort((a, b) => b.s.near - a.s.near);
        // The most typical, and two out towards the edge, for a figure to be drawn through.
        return [mine[0], mine[Math.floor(mine.length * 0.45)], mine[Math.floor(mine.length * 0.75)]].flatMap((x) => (x ? [x.i] : []));
    });
    const columns = { id: stars.map((s) => s.id), text: stars.map((s) => s.text), at: stars.map((s) => s.at), topic: stars.map((s) => s.topic), near: stars.map((s) => s.near), anchors };
    const sky = { made_at: new Date(TO).toISOString(), model: 'demo', groups, topics, remarks: {} };
    return (made = { total: stars.length, sky, stars: columns, waiting: 0, makers: { llm: null, embeddings: null }, job_id: null });
}
export const demoRemarks = () => {
    const { groups } = demoSky().sky;
    return LINES.map(([text, name]) => ({ text, group: groups.find((g) => g.name === name)?.id ?? null }));
};
/** One of its stars, as the real ones are told of. */
export function demoStar(id) {
    const { stars, sky } = demoSky();
    const i = stars.id.indexOf(id);
    const [text, at] = [stars.text[i] ?? '', stars.at[i] ?? FROM];
    const d = new Date(at);
    const day = (ms) => new Date(ms).toISOString().slice(0, 10);
    const others = stars.text.flatMap((t, j) => (t === text && j !== i ? [{ id: stars.id[j], day: day(stars.at[j]) }] : [])).reverse();
    // On the way to it: what one types before one's finished.
    const words = text.split(' ');
    const steps = words.length > 3 && own(id, 20) < 0.4 ? [{ text: words.slice(0, 2).join(' '), at: at - 21_000 }, { text: words.slice(0, -1).join(' '), at: at - 9000 }] : [];
    const topic = sky.topics[stars.topic[i]];
    return { id, text, at, day: day(at), time: d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }), steps, places: [], group: topic?.group ?? null, pages: [], others: others.slice(0, 8), others_total: others.length };
}
