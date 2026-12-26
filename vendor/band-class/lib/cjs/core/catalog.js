"use strict";
/**
 * Band Class (a Data Toy) — everything a student can be made of: the scene
 * kits their room is built from, the modifiers on top, instruments, outfits,
 * hair and accessories. Pure data, shared by the server (the LLM chooses
 * from these ids) and the client (the pixel renderer draws them; pickers list
 * them).
 *
 * Each item has a `hint`, the LLM's guide for when it fits. The user can
 * switch items off (so the LLM won't pick them) and rewrite labels and hints
 * (see CatalogOverrides in state.ts).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.LOOK_KINDS = exports.CATALOG = exports.STORY_SECTIONS = exports.FORMS = exports.COLOUR_PARTS = exports.SKIN_TONES = exports.MAX_EXTRAS = exports.ACCESSORIES = exports.HAIR_COLORS = exports.HAIR_STYLES = exports.INSTRUMENT_FINISHES = exports.INSTRUMENT_MODELS = exports.FACIAL_HAIR = exports.PATTERNS = exports.LAYERS = exports.SHOES = exports.BOTTOMS = exports.HEIGHTS = exports.BUILDS = exports.OUTFITS = exports.INSTRUMENTS = exports.MODIFIERS = exports.MODIFIER_GROUPS = exports.WALL_PROPS = exports.riseIn = exports.sizeIn = exports.KITS = exports.KIT_CATEGORIES = void 0;
exports.kitsByCategory = kitsByCategory;
exports.cleanExtras = cleanExtras;
exports.inCatalog = inCatalog;
exports.modifierGroupOf = modifierGroupOf;
exports.cleanModifiers = cleanModifiers;
/** What sort of place a room is: how the lists of rooms are divided up, in this order. */
exports.KIT_CATEGORIES = [
    { id: 'home', label: 'Home & hangouts' },
    { id: 'music', label: 'Stages & studios' },
    { id: 'cities', label: 'Cities' },
    { id: 'nature', label: 'Mountains, woods & wild places' },
    { id: 'water', label: 'By the water' },
    { id: 'old', label: 'Old & grand places' },
    { id: 'days', label: 'Days & nights out' },
    { id: 'travel', label: 'On the move' },
    { id: 'scifi', label: 'Science Fiction' },
];
exports.KITS = [
    { id: 'bedroom', label: 'Bedroom studio', category: 'home', indoor: true, hint: 'a small room with an unmade bed, a desk, posters and a window on the street; staying in, making things alone late at night, first songs, daydreaming, homesickness, teenage or early-twenties feelings' },
    { id: 'rooftop', label: 'New York City', category: 'cities', indoor: false, hint: 'Manhattan across the East River from Brooklyn: the bridge with its stone arches, the Empire State and One World Trade lit up, a ferry, pigeons, bulbs over a boardwalk; big-city life, nights out, ambition' },
    { id: 'beach', label: 'Beach', category: 'water', indoor: false, hint: 'a cove under brown cliffs with a bridge along them, a big red umbrella, a surfer; summers, holidays, coastal towns, ease' },
    { id: 'forest', label: 'Autumn river', category: 'nature', indoor: false, hint: 'a wide stony river between red and gold trees, a small fire, a bird that comes to the hand; retreat, hiking, quiet, folk' },
    { id: 'cafe', label: 'Café', category: 'home', indoor: true, hint: 'a corner café with a long counter, steaming cups and a red coffee merchant across the street; waiting tables, writing, studying, regulars, gossip, first dates, a daily routine that holds a life together' },
    { id: 'train', label: 'Train carriage', category: 'travel', indoor: true, hint: 'a carriage with seats, luggage and wide windows, empty country going by outside; commuting, couriers, running away, long-distance love, in-between times, not having arrived yet' },
    { id: 'stage', label: 'Concert stage', category: 'music', indoor: true, hint: 'a big stage with amplifiers, spotlights and a crowd in the dark; performing, confidence, stage fright, fame, being seen, loud guitar music, the night everything was building up to' },
    { id: 'observatory', label: 'Hilltop at night', category: 'nature', indoor: false, hint: 'a rocky ridge under the Milky Way over a sea of cloud, a telescope, a lit tent, paper lanterns rising; wonder, ambient, space, solitude' },
    { id: 'cabin', label: 'Snowy cabin', category: 'home', indoor: true, hint: 'a log cabin with a fire, blankets and deep snow at the window; winters, recovery, hibernating, cosiness, being snowed in with someone, telling stories, acoustic music' },
    { id: 'desert', label: 'Open desert', category: 'nature', indoor: false, hint: 'a bare, dusty valley ringed by flat-topped mountains, a few huge strange sculptures (a red lattice tower that burns at night, black thorns, a giant toadstool) and hardly anyone about, like AfrikaBurn or Burning Man (no roads, no motels); vastness, freedom, reinvention' },
    { id: 'library', label: 'Library', category: 'home', indoor: true, hint: 'tall bookshelves with a gallery and a ladder, green lamps, a globe, a window seat; studying, archives, secrets in old papers, history, patience, someone who keeps or mends things' },
    { id: 'garden', label: 'Pink fields', category: 'nature', indoor: false, hint: 'fields of pink moss phlox below Mount Fuji, a cherry in bloom, a peacock; spring, growing things, family, calm' },
    { id: 'subway', label: 'Subway platform', category: 'travel', indoor: true, hint: 'a tiled platform with a red mosaic that says THE NOISE, a departure board, trains rushing through; city routine, anonymity, busking, rush, night shifts, missed connections' },
    { id: 'lighthouse', label: 'Lighthouse', category: 'water', indoor: false, hint: 'a light on a green headland at the end of a sandstone spit, heavy sea, mushroom rocks; guiding, waiting, weathering storms' },
    { id: 'diner', label: 'Diner', category: 'home', indoor: true, hint: 'booths, a long counter, a jukebox and a neon sign; late nights, night shifts, Americana, friends who always meet in the same place, coffee refills, talking something through until morning' },
    { id: 'harbor', label: 'Harbor', category: 'water', indoor: false, hint: 'a fishing boat at a quay, a great orange bridge going away into fog; leaving, arriving, port cities, change' },
    { id: 'club', label: 'Dance club', category: 'music', indoor: true, hint: 'a light-up floor, a mirror ball, a DJ, a giant neon A and lasers of every colour; dance, EDM, house, trance, nights out, letting go, desire, becoming someone else after dark' },
    { id: 'arcade', label: 'Arcade', category: 'days', indoor: true, hint: 'rows of glowing game cabinets, prize machines and tokens; games, chiptune, being a kid, rivalry, high scores, obsession, friends after school, one more try' },
    { id: 'festival', label: 'Festival field', category: 'music', indoor: false, hint: 'a huge stage with lasers across a field, a crowd, tents and flags; summers, anthems, belonging to a crowd, losing and finding friends, euphoria, electronic and stadium music' },
    { id: 'studio', label: 'Recording studio', category: 'music', indoor: true, hint: 'a mixing desk, tape machines and a vocal booth with a red light; making music, producing, perfectionism, collaboration, one more take, a breakthrough, someone who listens for a living' },
    { id: 'carnival', label: 'Fairground', category: 'days', indoor: false, hint: 'a big wheel that draws rings of light, hot air balloons, striped tents; fun, fairs, childhood, family days, nostalgia' },
    { id: 'space', label: 'Space station', category: 'scifi', indoor: true, hint: 'portholes onto stars and a planet, blinking consoles, things floating; sci-fi, synths, distance, isolation, keeping watch, big dreams, someone very far from home' },
    { id: 'rink', label: 'Central Park', category: 'cities', indoor: false, hint: 'Central Park in the fall: rowing boats by Bow Bridge, towers over the trees, old lamps along a path, a saxophonist, fireflies, leaves coming down; walks, first cold days, crushes, thinking things over' },
    { id: 'square', label: 'Times Square', category: 'cities', indoor: false, hint: 'a canyon of screens, yellow cabs, a crossing full of people; arriving, overwhelm, spectacle, fame, pop' },
    { id: 'lanterns', label: 'Taipei', category: 'cities', indoor: false, hint: 'the lookout on Elephant Mountain over Taipei: Taipei 101 standing over the whole city, tiers of it lighting up, deep green hills, red lanterns, photographers in a row; travel, appetite, nights abroad, new year, ambition' },
    { id: 'castle', label: 'Castle moat', category: 'old', indoor: false, hint: 'a white Japanese castle lit up over still water, cherry blossom, candle boats, koi; reflection, elegance, patience, old places' },
    { id: 'reef', label: 'Coral reef', category: 'water', indoor: false, hint: 'the sea floor among coral, jellyfish that open and close in time, a turtle, two divers waving; weightless, dreamy, ambient, another world' },
    { id: 'waterfall', label: 'Kirkjufellsfoss', category: 'nature', indoor: false, hint: 'the falls in Iceland below Kirkjufell, a peak like a hat, with a small bridge over them, shaggy horses, the northern lights; awe, epic, cold air, road trips' },
    { id: 'hills', label: 'Olive hills', category: 'nature', indoor: false, hint: 'a Tuscan morning: olive trees, poppies, a town on a hill, hot air balloons, supper laid in the grass; romance, slow days, warmth' },
    { id: 'ruins', label: 'Machu Picchu', category: 'old', indoor: false, hint: 'Machu Picchu in early sun: rows of roofless stone houses running up to Huayna Picchu, green terraces, cloud pouring past the peak, llamas, the Milky Way; pilgrimage, effort rewarded, mystery' },
    { id: 'icecave', label: 'Ice cave', category: 'nature', indoor: false, hint: 'a vault of blue ice with light running through it, a stream of meltwater, icicles; stillness, glitch, electronica, something hidden' },
    { id: 'backroom', label: 'Bar stage', category: 'music', indoor: true, hint: 'a tiny stage inside an arch of bulbs in the back room of a bar, a band packed in, candles on red tables; first gigs, jazz, open mics, friends who play' },
    { id: 'skatepark', label: 'Skate park', category: 'days', indoor: false, hint: 'concrete ramps, a painted wall and a chain-link fence by the sea, palms, a boombox; rebellion, pop-punk, endless summer, starting over loudly' },
    { id: 'saloon', label: 'Frontier saloon', category: 'home', indoor: true, hint: 'swing doors onto red mesas, a long bar, a piano that plays by itself, a wagon-wheel lamp; the West, loops, old songs made strange, waking up' },
    { id: 'nursery', label: 'Nursery', category: 'home', indoor: true, hint: 'a crib, a turning mobile, a moon night light, a rocking chair; small children, lullabies, tenderness, long nights in' },
    { id: 'pinenest', label: 'Nest in the pines', category: 'nature', indoor: false, hint: 'a mossy bough high among misty pines, an owl on a great nest, lanterns; sheltering, waiting, preparing, quiet' },
    { id: 'themepark', label: 'Coaster park', category: 'days', indoor: false, hint: 'five great roller coasters on one skyline (Twisted Colossus, Wildcat\'s Revenge, Takabisha, Mystic Timbers, Kingda Ka), trains full of people with their hands up, lights chasing along the tracks; thrills, adrenaline, summer trips, big drops, being brave' },
    { id: 'capetown', label: 'Cape Town', category: 'cities', indoor: false, hint: 'Signal Hill over Cape Town: cloud pouring off the flat top of Table Mountain, Lion\'s Head, the city bowl and its harbour, proteas, somebody going over on a paraglider; far from home, awe, adventure, starting again, golden evenings' },
    { id: 'seoul', label: 'Seoul', category: 'cities', indoor: false, hint: 'Namsan over Seoul: the tower on its hill, jagged mountains behind a sea of lights, a bridge that is a rainbow fountain, a fence of lovers\' padlocks, lotus lanterns; first times alone abroad, romance, K-pop, promises' },
    { id: 'barcelona', label: 'Barcelona', category: 'cities', indoor: false, hint: 'a winding bench of broken tiles over Barcelona: the Sagrada Família still going up, searchlights over Montjuïc, the sea, a mosaic dragon, parakeets; warmth, art, long evenings, colour, playfulness' },
    { id: 'sanfrancisco', label: 'San Francisco', category: 'cities', indoor: false, hint: 'a green slope thick with yellow flowers over the bay: the Golden Gate in the fog, the Transamerica Pyramid, painted houses, a cable car; new jobs, reinvention, optimism, hills, indie and house' },
    { id: 'tokyo', label: 'Tokyo', category: 'cities', indoor: false, hint: 'a crossing in Tokyo in the rain: signs up every wall, umbrellas, a train over the street, skewers at a stall with red lanterns, Tokyo Tower glowing at the end; neon, city pop, anime, getting lost on purpose, friends abroad' },
    { id: 'lisbon', label: 'Lisbon', category: 'cities', indoor: false, hint: 'a terrace over Lisbon in golden light: tiled roofs down the hills to a red bridge over the river, a castle, washing on lines, the yellow tram, a green coffee kiosk, somebody playing the guitar under a pine; longing, saudade, long goodbyes, late sun, old songs, living somewhere that is not home' },
    { id: 'london', label: 'London', category: 'cities', indoor: false, hint: "a London pavement with St Paul's at the end of the street: red double-decker buses, black cabs, a telephone box, a fish and chip shop, a pedicab wreathed in purple lights, petunias on the railings; hurry, wit, theatre, britpop, messages and missed calls, small kindnesses in a big city" },
    { id: 'montreal', label: 'Montreal', category: 'cities', indoor: false, hint: 'the Old Port of Montreal: a white clock tower, a great wheel lit up, boats in their berths, a silver dome of triangles across the river, blue parasols, a cart of hot pastries; work trips that turn into friendships, two languages, bicycles, keeping time, a clean start by the water' },
    { id: 'torii', label: 'Path of gates', category: 'old', indoor: false, hint: 'a tunnel of orange torii gates climbing a forested mountain in Japan, lanterns under the lintels, stone foxes in red bibs, a small shrine with a bell, a stall of lucky charms; pilgrimage, travelling alone, one step after another, luck, promises, a decision about to be made' },
    { id: 'oahu', label: 'Oahu ridge', category: 'nature', indoor: false, hint: 'a knife-edge of a trail high over Honolulu: green fluted mountains, mist blowing across, a rope from stake to stake, Diamond Head and the ocean far below, a rainbow, a rescue helicopter; daring, getting in too deep and laughing about it, being rescued, nerve, trusting the people one is roped to' },
    { id: 'silenci', label: 'Mirador del Silenci', category: 'nature', indoor: false, hint: 'a stone ledge in Catalonia above a sea of cloud: white cliffs, layer on layer of blue mountains, vultures circling, a small lit chapel, a steel frame to sit in and look; silence, being heard at last, recovery, thinking it through, prayer, the end of a long climb' },
    { id: 'lakegeorge', label: 'Lake George', category: 'water', indoor: false, hint: 'a mountain lake when the leaves turn: a carpet of red and gold on round stones, a dock with an older couple arm in arm, a white house on the far shore, a loon, mist at sunrise, fireworks over the water at night; family, parents growing older, harvest, gratitude, waiting for a child, letting go gracefully' },
    { id: 'eclipse', label: 'Solar eclipse', category: 'nature', indoor: false, hint: 'a log cabin by a lake among tall firs below a snowy volcano, where at midday the moon covers the sun: a black disc in a white crown, stars in the daytime, a sunset all round the horizon, friends by a fire, a confused owl; once-in-a-lifetime days, fate, awe, endings that are beginnings, obsession, the dark that passes' },
    { id: 'cave', label: 'Great cave', category: 'nature', indoor: true, hint: 'a vast limestone cavern in Kentucky: lamps throwing light up the walls, a shaft with iron stairs going down and down, blind white fish in a pool, bats, a guide with a lantern, daylight at the way out; digging into the past, secrets, depression and finding the way up, echoes, patience, what lies underneath' },
    { id: 'grandcentral', label: 'Grand Central', category: 'old', indoor: true, hint: 'the main hall of Grand Central in New York: a golden clock everyone meets under, sunbeams through arched windows, stars painted on a green ceiling, commuters crossing, a cellist in a dinner jacket; meetings and partings, timing, crossroads, ambition, a stranger in a crowd, being almost late' },
    { id: 'trainshow', label: 'Holiday train show', category: 'days', indoor: true, hint: 'a glasshouse in winter with model trains running over bridges of twigs, tiny New York landmarks made of bark and lit from inside, poinsettias, palms, snow falling past the glass; Christmas, making small careful things, childhood wonder, taking a child somewhere, warmth in the cold, hobbies' },
    { id: 'opera', label: 'Opera house', category: 'old', indoor: true, hint: 'the lobby of a great opera house: red carpeted stairs sweeping up between white balconies, crystal chandeliers like fireworks, champagne at the interval, gowns, a fountain outside, somebody down on one knee; grandeur, proposals, high drama, dressing up, big voices, a love affair with the past' },
    { id: 'records', label: 'Record shop', category: 'music', indoor: true, hint: 'a record shop with colored vinyl turning on the wall, bins to dig through, sleeves to the ceiling, a neon sign, a turntable on the counter, headphones by the window; collecting, obsession, crate-digging, first jobs, finding the one song, friends with better taste, arguments about music' },
    { id: 'fenway', label: 'Fenway Park', category: 'days', indoor: false, hint: 'a night game at the old ballpark in Boston: floodlights, the tall green wall with its scoreboard, the crowd doing the wave, a batter who might send one over it, pretzels and peanuts; loyalty, losing and coming back anyway, crowds that sing, superstition, a parent and a child, teams, big moments under pressure' },
    { id: 'airfield', label: 'Airfield show', category: 'days', indoor: false, hint: 'a small airfield on open day: yellow and green biplanes, four planes in formation trailing colored smoke, a parachutist, classic cars with their hoods up, a hangar where something is being mended; learning to fly, daring, engines, mechanics, tinkering, heroes, leaving the ground, old machines kept alive' },
    { id: 'movienight', label: 'Backyard movie night', category: 'home', indoor: false, hint: 'a film about a shark on a sheet hung from a house, neighbors in folding chairs on the grass, a popcorn machine popping, a projector beam full of moths, fireflies, string lights in an oak; neighborhood, summer evenings, retirement, community, first scary films, belonging somewhere, simple happiness' },
    { id: 'titan', label: 'Titan', category: 'scifi', indoor: false, hint: 'a deck hung over the orange clouds of Saturn\'s biggest moon: Saturn enormous in the sky with its rings, balloon towns, airships, people flying with wings strapped to their arms, a small ship on its pad; first footsteps, being very far from home and glad of it, wonder, pioneers, letters that take an hour to arrive, courage' },
    { id: 'ringworld', label: 'Ring world', category: 'scifi', indoor: false, hint: 'green country on the inside of a ring so big that it goes up at both ends and meets overhead: seas, clouds and cities along it, night sweeping round it in bands, meadows, a river, kites; seeing how it all joins up, coming full circle, homesickness for somewhere impossible, long journeys, optimism' },
    { id: 'cylinder', label: 'Spinning habitat', category: 'scifi', indoor: true, hint: 'farmland inside a turning cylinder in space: fields, rivers, lakes and towns curling up both sides to hang overhead, long windows full of sun, people pedalling through the air along the middle; community, a new start, small-town life somewhere extraordinary, gardening, upside-down feelings, building something together' },
    { id: 'dyson', label: 'Dyson swarm', category: 'scifi', indoor: true, hint: 'a platform close to a star that is half caged in girders and golden panels, light breaking through the gaps, flares, thousands of tiny ships at work; ambition, burning bright, obsession, work far bigger than one life, power, daring to get too close' },
    { id: 'elevator', label: 'Space elevator', category: 'scifi', indoor: true, hint: 'a glass balcony part of the way up a cable from the sea to the stars: the curve of the Earth below, storms and city lights, climbers going past, a station overhead; rising, leaving, seeing home whole for the first time, slow patient climbs, promotion, nerves, perspective' },
    { id: 'shipyard', label: 'Orbital shipyard', category: 'scifi', indoor: true, hint: 'a gantry beside an enormous starship that is half built, showers of welding sparks, cranes, drones, painters on a line, a blue planet behind; making something by hand, teamwork, apprentices, craft, getting ready to go, a dream that is nearly finished' },
    { id: 'blackhole', label: 'Black hole', category: 'scifi', indoor: true, hint: 'an observation deck facing a black hole: a ring of fire bent up and over it, stars smeared round its edge, probes stretching out as they fall, scientists at their instruments; obsession, grief and gravity, time running differently, the point of no return, awe, the one question somebody can\'t let go of' },
    { id: 'neonrain', label: 'Neon alley', category: 'scifi', indoor: false, hint: 'a narrow alley in the rain under neon signs, a noodle counter with steam and red lanterns, umbrellas, puddles full of color, a tram overhead, a cat in a doorway; late nights, comfort after a hard day, chance meetings, secrets, synths, romance, being looked after by strangers' },
    { id: 'highrise', label: 'Skyscraper city', category: 'scifi', indoor: false, hint: 'a ledge with a garden and a market stall halfway up towers that never seem to end, holograms of whales, koi and dancers swimming between them, bridges, flying cars, washing on lines; electronic music, hustle, dreams of making it, hackers, found family, living stacked on top of each other, nightlife' },
    { id: 'metropolis', label: 'City planet', category: 'scifi', indoor: false, hint: 'a landing platform above a city that covers its whole world: pale towers with gardens and waterfalls to the horizon, canyons between them going down and down, rivers of flying traffic, great ships coming in; arriving somewhere enormous, ambition, diplomacy, crowds, losing and finding yourself, destiny' },
    { id: 'marscity', label: 'Mars canyon city', category: 'scifi', indoor: false, hint: 'a terrace in the wall of the greatest canyon on Mars: lit homes cut into red cliffs, domes full of trees, a cable car across, rovers, dust devils, a small sun that sets blue; settling somewhere hard, stubborn hope, neighbors, making a home, endurance, a quiet kind of bravery' },
    { id: 'glowjungle', label: 'Glowing jungle', category: 'scifi', indoor: false, hint: 'a forest on another world where everything makes its own light: mushrooms as tall as houses, ferns that uncurl, floating creatures like lanterns, two moons, a shining stream; discovery, dreams, being changed by a place, ambient and psychedelic music, gentleness, wild imagination' },
    { id: 'greenship', label: 'Starship garden', category: 'scifi', indoor: true, hint: 'the overgrown greenhouse deck of an old starship: vines, fruit trees, bees and a little robot gardener, benches, a pond, and stars streaming past windows as tall as a cathedral\'s; generations, patience, inheritance, looking after things, a journey that others will finish, peace, growing up in between places' },
    { id: 'orsay', label: 'Paris', category: 'cities', indoor: true, hint: 'a dark gallery behind the giant glass clock of the Musée d\'Orsay in Paris, the city seen through its dial: Sacré-Cœur on its hill, slate roofs, the Tuileries, a balloon over the garden at night, paintings in gilt frames; Paris, art, time passing, romance, nostalgia, waiting, looking back' },
    { id: 'junction', label: 'Sky junction', category: 'travel', indoor: false, hint: 'the balcony of a signal box above the clouds, facing a colossal knot of railway lines that cross over and under each other between floating islands, little lit trains on all of them, a red one that hangs under its rail and loops, a bell, brass levers, a sleeping cat; choosing a direction, crossed paths, near misses, many lives at once, wanderlust, finding a way through a muddle' },
    { id: 'tahoe', label: 'Tahoe ski resort', category: 'days', indoor: false, size: 0.5, hint: 'a ski resort high above Lake Tahoe: skiers and snowboarders, a gondola from peak to peak, a party on the lodge deck, a torchlight parade under the northern lights; winter trips, learning by falling over, speed, showing off, old friends, après-ski' },
    { id: 'brooklyn', label: 'NYC from Brooklyn', category: 'cities', indoor: false, size: 0.5, hint: 'Lower Manhattan at sunset from high up on a Brooklyn roof, One World Trade in the middle, the Brooklyn Bridge curving in with its traffic, pigeons, a camera on a tripod, neighbours at the grill; ambition, homecoming, summer nights, watching the city from just outside it, taking photographs' },
    { id: 'ballmachine', label: 'Ball machine', category: 'days', indoor: true, size: 0.5, rise: 234, hint: 'a science museum hall with a giant rolling ball machine three storeys high, balls dropping onto chimes, a drum and a gong, a river city outside, a sleepover on the floor at night; curiosity, tinkering, patterns that repeat, childhood wonder, cause and effect, keeping things running' },
];
const sizes = new Map(exports.KITS.map((k) => [k.id, k.size ?? 1]));
/** How big people are in a room (see `KitItem.size`). */
const sizeIn = (kit) => sizes.get(kit) ?? 1;
exports.sizeIn = sizeIn;
const rises = new Map(exports.KITS.map((k) => [k.id, k.rise ?? 0]));
/** How far up there is to look in a room (see `KitItem.rise`). */
const riseIn = (kit) => rises.get(kit) ?? 0;
exports.riseIn = riseIn;
/** Props that hang on a wall; where there's none, out of doors, they stand on an easel (but for the lights, which go right across). */
exports.WALL_PROPS = new Set(['poster', 'neon-sign', 'map', 'string-lights']);
const categoryOf = new Map(exports.KITS.map((k) => [k.id, k.category]));
/** Rooms by category, each category's by name (as they're called now: people rename them), so one is quick to find. */
function kitsByCategory(kits) {
    return exports.KIT_CATEGORIES.map((c) => ({
        ...c,
        kits: kits.filter((k) => categoryOf.get(k.id) === c.id).sort((a, b) => a.label.localeCompare(b.label)),
    })).filter((c) => c.kits.length);
}
exports.MODIFIER_GROUPS = [
    {
        id: 'time',
        label: 'Time of day',
        max: 1,
        items: [
            { id: 'dawn', label: 'Dawn', hint: 'beginnings, early starts, hope' },
            { id: 'day', label: 'Day', hint: 'ordinary, bright, busy' },
            { id: 'dusk', label: 'Dusk', hint: 'endings, nostalgia, golden hour' },
            { id: 'night', label: 'Night', hint: 'late listening, solitude, nightlife' },
        ],
    },
    {
        id: 'weather',
        label: 'Weather',
        max: 1,
        items: [
            { id: 'clear', label: 'Clear', hint: 'nothing in the air' },
            { id: 'rain', label: 'Rain', hint: 'melancholy, rainy cities, staying in' },
            { id: 'snow', label: 'Snow', hint: 'winter, stillness' },
            { id: 'fog', label: 'Fog', hint: 'uncertainty, dreaminess' },
            { id: 'fireflies', label: 'Fireflies', hint: 'summer nights, magic' },
            { id: 'petals', label: 'Falling petals', hint: 'spring, romance, new love' },
            { id: 'leaves', label: 'Falling leaves', hint: 'autumn, change, letting go' },
            { id: 'shooting-stars', label: 'Shooting stars', hint: 'wishes, big dreams' },
        ],
    },
    {
        id: 'light',
        label: 'Lighting',
        max: 1,
        items: [
            { id: 'natural', label: 'Natural', hint: 'plain light' },
            { id: 'warm', label: 'Warm lamplight', hint: 'cosy, safe, home' },
            { id: 'neon', label: 'Neon glow', hint: 'electronic, nightlife, synth' },
            { id: 'candle', label: 'Candlelight', hint: 'intimate, quiet, romantic' },
            { id: 'cool', label: 'Cool moonlight', hint: 'lonely, calm, blue' },
        ],
    },
    {
        id: 'props',
        label: 'Props',
        max: 4,
        items: [
            { id: 'plant', label: 'Potted plant', hint: 'growing, care' },
            { id: 'records', label: 'Record crate', hint: 'collecting music' },
            { id: 'poster', label: 'Band poster', hint: 'fandom' },
            { id: 'string-lights', label: 'String lights', hint: 'festive, dreamy' },
            { id: 'cat', label: 'Cat', hint: 'company, home' },
            { id: 'dog', label: 'Dog', hint: 'loyalty, walks, family' },
            { id: 'lamp', label: 'Floor lamp', hint: 'evenings in' },
            { id: 'neon-sign', label: 'Neon sign', hint: 'nightlife' },
            { id: 'telescope', label: 'Telescope', hint: 'curiosity, space' },
            { id: 'books', label: 'Stack of books', hint: 'study, reading' },
            { id: 'coffee', label: 'Coffee cup', hint: 'work, mornings' },
            { id: 'suitcase', label: 'Suitcase', hint: 'travel, moving' },
            { id: 'bicycle', label: 'Bicycle', hint: 'getting around, freedom' },
            { id: 'skateboard', label: 'Skateboard', hint: 'youth, rebellion' },
            { id: 'candles', label: 'Candles', hint: 'ritual, calm' },
            { id: 'radio', label: 'Radio', hint: 'old songs, background music' },
            { id: 'camera', label: 'Camera', hint: 'memories, travel' },
            { id: 'map', label: 'Map', hint: 'plans, journeys' },
            { id: 'cassettes', label: 'Cassette tapes', hint: 'mixtapes, nostalgia' },
            { id: 'turntable', label: 'Turntable', hint: 'DJing, vinyl' },
            { id: 'flowers', label: 'Flowers', hint: 'love, celebration' },
            { id: 'balloons', label: 'Balloons', hint: 'parties, joy, birthdays' },
        ],
    },
];
exports.MODIFIERS = exports.MODIFIER_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.id })));
exports.INSTRUMENTS = [
    { id: 'acoustic-guitar', label: 'Acoustic guitar', hint: 'folk, singer-songwriter, indie' },
    { id: 'electric-guitar', label: 'Electric guitar', hint: 'rock, punk, indie' },
    { id: 'bass', label: 'Bass guitar', hint: 'groove, funk, steady' },
    { id: 'drums', label: 'Drum kit', hint: 'big rhythms, anthems' },
    { id: 'snare', label: 'Marching snare', hint: 'energy, momentum, exercise' },
    { id: 'keyboard', label: 'Keyboard', hint: 'pop, piano songs' },
    { id: 'keytar', label: 'Keytar', hint: 'synth-pop, electronic, 80s' },
    { id: 'synth', label: 'Synthesizer', hint: 'electronic, ambient' },
    { id: 'saxophone', label: 'Saxophone', hint: 'jazz, romance, late nights' },
    { id: 'trumpet', label: 'Trumpet', hint: 'brass, jazz, triumph' },
    { id: 'trombone', label: 'Trombone', hint: 'ska, brass bands, humour' },
    { id: 'violin', label: 'Violin', hint: 'classical, strings, drama' },
    { id: 'cello', label: 'Cello', hint: 'classical, soundtrack, depth' },
    { id: 'flute', label: 'Flute', hint: 'light, airy, nature' },
    { id: 'clarinet', label: 'Clarinet', hint: 'classical, klezmer, playful' },
    { id: 'harp', label: 'Harp', hint: 'dreamy, gentle, night' },
    { id: 'ukulele', label: 'Ukulele', hint: 'sunny, light-hearted' },
    { id: 'banjo', label: 'Banjo', hint: 'country, bluegrass' },
    { id: 'accordion', label: 'Accordion', hint: 'folk, European, wistful' },
    { id: 'tambourine', label: 'Tambourine', hint: 'joy, backup, gospel' },
    { id: 'triangle', label: 'Triangle', hint: 'small part, humble, tender' },
    { id: 'xylophone', label: 'Xylophone', hint: 'children, playful' },
    { id: 'turntables', label: 'Turntables', hint: 'hip-hop, DJ, dance' },
    { id: 'microphone', label: 'Microphone', hint: 'vocals, pop, rap, the lead' },
    { id: 'baton', label: 'Conductor’s baton', hint: 'classical, control, leading' },
    { id: 'chimes', label: 'Chimes', hint: 'meditation, calm, spa' },
    { id: 'floor-tom', label: 'Floor tom', hint: 'booming, chant-along, digging in' },
    { id: 'player-piano', label: 'Player piano', hint: 'old saloons, loops, eerie covers' },
    { id: 'singing-bowl', label: 'Singing bowl', hint: 'meditation, stillness' },
    { id: 'wooden-flute', label: 'Wooden flute', hint: 'breathy, slow, forests' },
    { id: 'music-box', label: 'Music box', hint: 'small, tender, a tune that comes back' },
    { id: 'rainstick', label: 'Rainstick', hint: 'white noise, shelter, calm' },
    { id: 'rattle', label: 'Rattle', hint: 'the very young' },
];
exports.OUTFITS = [
    { id: 'tee', label: 'T-shirt', hint: 'casual' },
    { id: 'hoodie', label: 'Hoodie', hint: 'comfort, youth, staying in' },
    { id: 'denim-jacket', label: 'Denim jacket', hint: 'indie, road trips' },
    { id: 'leather-jacket', label: 'Leather jacket', hint: 'rock, rebellion' },
    { id: 'dress', label: 'Dress', hint: 'romance, occasions' },
    { id: 'overalls', label: 'Overalls', hint: 'work, crafts, gardening' },
    { id: 'suit', label: 'Suit', hint: 'career, formality, ambition' },
    { id: 'sweater', label: 'Sweater', hint: 'cosy, autumn' },
    { id: 'jumpsuit', label: 'Jumpsuit', hint: 'pilots, mechanics, space' },
    { id: 'cardigan', label: 'Cardigan', hint: 'gentle, bookish' },
    { id: 'tank', label: 'Tank top', hint: 'summer, gym' },
    { id: 'raincoat', label: 'Raincoat', hint: 'rainy places, explorers' },
    { id: 'robe', label: 'Robe', hint: 'rest, spa, night' },
    { id: 'band-uniform', label: 'Band uniform', hint: 'marching, discipline' },
    { id: 'flannel', label: 'Flannel shirt', hint: 'grunge, outdoors' },
    { id: 'band-tee', label: 'Band T-shirt', hint: 'fandom, gigs' },
    { id: 'turtleneck', label: 'Turtleneck', hint: 'moody, artistic, jazz' },
    { id: 'crop-top', label: 'Crop top', hint: 'pop, dance, summer nights' },
    { id: 'tracksuit', label: 'Tracksuit', hint: 'hip-hop, sport, 90s' },
    { id: 'kimono', label: 'Kimono jacket', hint: 'calm, travel, elegance' },
    { id: 'polo', label: 'Polo shirt', hint: 'neat, mod, golf' },
    { id: 'puffer', label: 'Puffer jacket', hint: 'winter cities, streetwear' },
    { id: 'field-shirt', label: 'Field shirt', hint: 'digs, expeditions, a white collar' },
    { id: 'off-shoulder', label: 'Off-the-shoulder top', hint: 'summer nights, rooftops, romance' },
    { id: 'spacesuit', label: 'Spacesuit', hint: 'astronauts, far outposts' },
    { id: 'gown', label: 'Ruffled gown', hint: 'saloons, old theatres, drama' },
    { id: 'flight-suit', label: 'Flight suit', hint: 'pilots, couriers, synths' },
    { id: 'tailcoat', label: 'Conductor’s coat', hint: 'leading, orchestras, gold trim' },
    { id: 'shearling', label: 'Shearling jacket', hint: 'aviators, homecomings, warmth' },
];
const NONE = { id: 'none', label: 'None', hint: '' };
/** Body types: any student may have any of them. */
exports.BUILDS = [
    { id: 'average', label: 'Average', hint: '' },
    { id: 'slim', label: 'Slim', hint: '' },
    { id: 'broad', label: 'Broad', hint: '' },
    { id: 'round', label: 'Round', hint: '' },
    { id: 'curvy', label: 'Curvy', hint: '' },
    { id: 'expecting', label: 'Expecting', hint: '', own: true },
];
exports.HEIGHTS = [
    { id: 'short', label: 'Short', hint: '' },
    { id: 'medium', label: 'Medium', hint: '' },
    { id: 'tall', label: 'Tall', hint: '' },
];
exports.BOTTOMS = [
    { id: 'jeans', label: 'Jeans', hint: 'everyday' },
    { id: 'ripped', label: 'Ripped jeans', hint: 'punk, grunge' },
    { id: 'baggy', label: 'Baggy trousers', hint: 'skate, 90s, hip-hop' },
    { id: 'slacks', label: 'Smart trousers', hint: 'work, formal' },
    { id: 'flares', label: 'Flares', hint: '70s, disco, folk rock' },
    { id: 'shorts', label: 'Shorts', hint: 'summer, sport' },
    { id: 'skirt', label: 'Skirt', hint: 'pop, indie' },
    { id: 'cargo', label: 'Cargo trousers', hint: 'practical, outdoors, rave' },
    { id: 'joggers', label: 'Joggers', hint: 'comfort, sport' },
];
exports.SHOES = [
    { id: 'trainers', label: 'Trainers', hint: 'everyday, sport' },
    { id: 'high-tops', label: 'High-tops', hint: 'indie, basketball, punk' },
    { id: 'boots', label: 'Boots', hint: 'rock, winter, hiking' },
    { id: 'platforms', label: 'Platforms', hint: 'disco, glam, K-pop' },
    { id: 'smart', label: 'Smart shoes', hint: 'formal, jazz' },
    { id: 'sandals', label: 'Sandals', hint: 'beach, summer' },
    { id: 'wellies', label: 'Wellies', hint: 'rain, festivals, gardens' },
    { id: 'slippers', label: 'Slippers', hint: 'nights in, home' },
];
/** Worn open over the outfit. */
exports.LAYERS = [
    NONE,
    { id: 'denim', label: 'Open denim jacket', hint: 'indie, road trips' },
    { id: 'leather', label: 'Open leather jacket', hint: 'rock, attitude' },
    { id: 'cardigan', label: 'Open cardigan', hint: 'gentle, bookish' },
    { id: 'varsity', label: 'Varsity jacket', hint: 'school, pop, 80s' },
    { id: 'long-coat', label: 'Long coat', hint: 'winter, drama, cities' },
    { id: 'open-shirt', label: 'Open shirt', hint: 'holidays, relaxed' },
    { id: 'waist-tie', label: 'Shirt round the waist', hint: 'grunge, 90s' },
    { id: 'vest', label: 'Waistcoat', hint: 'folk, dapper' },
];
/** On the main garment. */
exports.PATTERNS = [
    { id: 'plain', label: 'Plain', hint: '' },
    { id: 'stripes', label: 'Stripes', hint: '' },
    { id: 'check', label: 'Check', hint: '' },
    { id: 'dots', label: 'Polka dots', hint: '' },
    { id: 'star', label: 'Big star', hint: '' },
    { id: 'bolt', label: 'Lightning bolt', hint: '' },
    { id: 'heart', label: 'Heart', hint: '' },
    { id: 'colour-block', label: 'Colour block', hint: '' },
    { id: 'sequins', label: 'Sequins', hint: '' },
];
exports.FACIAL_HAIR = [
    NONE,
    { id: 'stubble', label: 'Stubble', hint: '' },
    { id: 'moustache', label: 'Moustache', hint: '' },
    { id: 'goatee', label: 'Goatee', hint: '' },
    { id: 'beard', label: 'Beard', hint: '' },
];
/** Designs every instrument comes in. */
exports.INSTRUMENT_MODELS = [
    { id: 'classic', label: 'Classic', hint: 'traditional' },
    { id: 'modern', label: 'Modern', hint: 'sleek, electronic, new' },
    { id: 'custom', label: 'Customised', hint: 'stickers and odd shapes; rebels and fans' },
];
exports.INSTRUMENT_FINISHES = [
    { id: 'album', label: 'Album colours', hex: null, hint: 'from the album art' },
    { id: 'natural', label: 'Natural', hex: '#b9743c', hint: 'wood, brass' },
    { id: 'black', label: 'Black', hex: '#34303f', hint: 'heavy, sleek' },
    { id: 'white', label: 'White', hex: '#efe9df', hint: 'clean, glam' },
    { id: 'red', label: 'Red', hex: '#d3363f', hint: 'rock' },
    { id: 'blue', label: 'Blue', hex: '#3f78c9', hint: 'cool, blues' },
    { id: 'mint', label: 'Mint', hex: '#7fd1b6', hint: 'surf, indie' },
    { id: 'pink', label: 'Pink', hex: '#ec7fb2', hint: 'pop' },
    { id: 'gold', label: 'Gold', hex: '#e3ab3a', hint: 'brass, triumph' },
];
exports.HAIR_STYLES = [
    { id: 'short', label: 'Short', hint: '' },
    { id: 'buzz', label: 'Buzz cut', hint: '' },
    { id: 'bob', label: 'Bob', hint: '' },
    { id: 'long', label: 'Long', hint: '' },
    { id: 'ponytail', label: 'Ponytail', hint: '' },
    { id: 'bun', label: 'Bun', hint: '' },
    { id: 'curly', label: 'Curly', hint: '' },
    { id: 'afro', label: 'Afro', hint: '' },
    { id: 'mohawk', label: 'Mohawk', hint: '' },
    { id: 'pigtails', label: 'Pigtails', hint: '' },
    { id: 'braids', label: 'Braids', hint: '' },
    { id: 'spiky', label: 'Spiky', hint: '' },
    { id: 'wavy', label: 'Long and wavy', hint: '' },
    { id: 'swept', label: 'Swept back', hint: '' },
    { id: 'fade', label: 'Fade', hint: '' },
    { id: 'locs', label: 'Locs', hint: '' },
    { id: 'space-buns', label: 'Space buns', hint: '' },
    { id: 'mullet', label: 'Mullet', hint: '' },
    { id: 'bald', label: 'Bald', hint: '' },
];
exports.HAIR_COLORS = [
    { id: 'black', label: 'Black', hex: '#231f24', hint: '' },
    { id: 'dark-brown', label: 'Dark brown', hex: '#4a2f22', hint: '' },
    { id: 'brown', label: 'Brown', hex: '#7a4b2c', hint: '' },
    { id: 'auburn', label: 'Auburn', hex: '#8f3b23', hint: '' },
    { id: 'ginger', label: 'Ginger', hex: '#c8662c', hint: '' },
    { id: 'blonde', label: 'Blonde', hex: '#e0bd6a', hint: '' },
    { id: 'platinum', label: 'Platinum', hex: '#efe6cf', hint: '' },
    { id: 'grey', label: 'Grey', hex: '#a3a3ab', hint: '' },
    { id: 'pink', label: 'Pink', hex: '#ec7fb2', hint: '' },
    { id: 'blue', label: 'Blue', hex: '#4f7fe0', hint: '' },
    { id: 'green', label: 'Green', hex: '#4fae6e', hint: '' },
    { id: 'purple', label: 'Purple', hex: '#8a5ad6', hint: '' },
    { id: 'copper', label: 'Bright copper', hex: '#e0502a', hint: '' },
    { id: 'coral', label: 'Coral', hex: '#ff7a6b', hint: '' },
    { id: 'crimson', label: 'Crimson', hex: '#8a2a3a', hint: '' },
    { id: 'lavender', label: 'Lavender', hex: '#b48ae8', hint: '' },
    { id: 'silver', label: 'Silver', hex: '#dcdcf4', hint: '' },
    { id: 'midnight', label: 'Midnight plum', hex: '#3a2a4a', hint: '' },
];
exports.ACCESSORIES = [
    { id: 'none', label: 'None', hint: '' },
    { id: 'glasses', label: 'Glasses', hint: 'studious' },
    { id: 'sunglasses', label: 'Sunglasses', hint: 'cool, summer' },
    { id: 'headphones', label: 'Headphones', hint: 'always listening' },
    { id: 'beanie', label: 'Beanie', hint: 'cold, indie' },
    { id: 'cap', label: 'Cap', hint: 'sporty, casual' },
    { id: 'bow', label: 'Hair bow', hint: 'cute, pop' },
    { id: 'flower-crown', label: 'Flower crown', hint: 'festivals, spring' },
    { id: 'scarf', label: 'Scarf', hint: 'winter, travel' },
    { id: 'bandana', label: 'Bandana', hint: 'rebel, outdoors' },
    { id: 'earrings', label: 'Earrings', hint: 'style' },
    { id: 'star-clips', label: 'Star hair clips', hint: 'dreamy, playful' },
    { id: 'bucket-hat', label: 'Bucket hat', hint: 'festivals, 90s' },
    { id: 'cowboy-hat', label: 'Cowboy hat', hint: 'country, the West' },
    { id: 'round-glasses', label: 'Round glasses', hint: 'poets, 60s' },
    { id: 'heart-glasses', label: 'Heart glasses', hint: 'pop, love' },
    { id: 'trilby', label: 'Trilby', hint: 'jazz, ska' },
    { id: 'beret', label: 'Beret', hint: 'art, Paris' },
    { id: 'headband', label: 'Headband', hint: 'sport, 80s' },
    { id: 'cat-ears', label: 'Cat ears', hint: 'playful, anime' },
    { id: 'choker', label: 'Choker', hint: 'goth, 90s' },
    { id: 'chain', label: 'Gold chain', hint: 'hip-hop' },
    { id: 'freckles', label: 'Freckles', hint: '' },
    { id: 'face-paint', label: 'Face paint', hint: 'festivals, glam' },
    { id: 'backpack', label: 'Backpack', hint: 'school, travel' },
    { id: 'cape', label: 'Cape', hint: 'drama, heroes' },
    { id: 'straw-hat', label: 'Straw sun hat', hint: 'digs, gardens, summer' },
    { id: 'goggles', label: 'Pilot goggles', hint: 'pushed up on the forehead; flying, tinkering' },
    { id: 'visor', label: 'Hologram visor', hint: 'virtual worlds, idols, cyberpunk' },
    { id: 'hair-comb', label: 'Gold hair comb', hint: 'old-fashioned, dressed up' },
    { id: 'hair-clip', label: 'Hair clip', hint: 'practical, cheerful' },
    { id: 'closed-eyes', label: 'Eyes closed', hint: 'serene, lost in it' },
    { id: 'shoulder-bag', label: 'Shoulder bag', hint: 'carrying everyone’s things' },
    { id: 'mug', label: 'Mug', hint: 'coffee, long nights' },
    { id: 'aux-cable', label: 'Aux cable', hint: 'in charge of the music' },
    { id: 'baby-carrier', label: 'Baby carrier', hint: '', own: true },
];
/** Which accessories can't be worn together (one per place). */
const ACCESSORY_PLACE = {
    beanie: 'head', cap: 'head', 'bucket-hat': 'head', 'cowboy-hat': 'head', trilby: 'head', beret: 'head', 'flower-crown': 'head', headband: 'head', bandana: 'head', 'cat-ears': 'head', 'straw-hat': 'head', goggles: 'head',
    glasses: 'eyes', sunglasses: 'eyes', 'round-glasses': 'eyes', 'heart-glasses': 'eyes', visor: 'eyes',
    scarf: 'neck', choker: 'neck', chain: 'neck',
    backpack: 'back', cape: 'back',
    'shoulder-bag': 'front', 'baby-carrier': 'front', mug: 'hand', 'aux-cable': 'hand',
};
/** More accessories on top of the first one. */
exports.MAX_EXTRAS = 4;
/** Extra accessories that exist, aren't repeated, and don't share a place with `first` or each other. */
function cleanExtras(ids, first) {
    if (!Array.isArray(ids))
        return [];
    const taken = new Set([first, ACCESSORY_PLACE[first]].filter(Boolean));
    const out = [];
    for (const id of ids) {
        if (!inCatalog('accessories', id) || id === 'none' || taken.has(id))
            continue;
        const place = ACCESSORY_PLACE[id];
        if (place && taken.has(place))
            continue;
        taken.add(id);
        if (place)
            taken.add(place);
        out.push(id);
        if (out.length === exports.MAX_EXTRAS)
            break;
    }
    return out;
}
/** Skin tones, light to deep. */
exports.SKIN_TONES = ['#f6d7c3', '#eec1a0', '#d9a07a', '#b97a52', '#8d5636', '#5e3a26'];
/** Parts of a look that can be given a colour of their own, instead of one from the album art. */
exports.COLOUR_PARTS = [
    { id: 'hair', label: 'Hair' },
    { id: 'hair2', label: 'Hair, second' },
    { id: 'top', label: 'Outfit' },
    { id: 'trim', label: 'Trim' },
    { id: 'layer', label: 'Worn over it' },
    { id: 'bottom', label: 'Trousers or skirt' },
    { id: 'shoes', label: 'Shoes' },
    { id: 'accent', label: 'Accessories' },
    { id: 'instrument', label: 'Instrument' },
];
/** What kind of figure stands there. */
exports.FORMS = ['person', 'child', 'baby', 'chair'];
/** The sections of a student's story, in page order. */
exports.STORY_SECTIONS = [
    { id: 'who', label: 'Who they are in class' },
    { id: 'life', label: 'Their life outside class' },
    { id: 'music', label: 'Why this music' },
    { id: 'ending', label: 'How their chapter ends' },
];
exports.CATALOG = {
    kits: exports.KITS,
    modifiers: exports.MODIFIERS,
    instruments: exports.INSTRUMENTS,
    outfits: exports.OUTFITS,
    hair: exports.HAIR_STYLES,
    hairColors: exports.HAIR_COLORS,
    accessories: exports.ACCESSORIES,
    builds: exports.BUILDS,
    heights: exports.HEIGHTS,
    bottoms: exports.BOTTOMS,
    shoes: exports.SHOES,
    layers: exports.LAYERS,
    patterns: exports.PATTERNS,
    facialHair: exports.FACIAL_HAIR,
    models: exports.INSTRUMENT_MODELS,
    finishes: exports.INSTRUMENT_FINISHES,
};
/** The parts of a look that are one choice from a list, and which list. */
exports.LOOK_KINDS = {
    outfit: 'outfits',
    hair: 'hair',
    hairColor: 'hairColors',
    accessory: 'accessories',
    build: 'builds',
    height: 'heights',
    bottom: 'bottoms',
    shoes: 'shoes',
    layer: 'layers',
    pattern: 'patterns',
    facialHair: 'facialHair',
    model: 'models',
    finish: 'finishes',
};
const idSets = Object.fromEntries(Object.entries(exports.CATALOG).map(([k, items]) => [k, new Set(items.map((i) => i.id))]));
function inCatalog(kind, id) {
    return typeof id === 'string' && idSets[kind].has(id);
}
function modifierGroupOf(id) {
    return exports.MODIFIERS.find((m) => m.id === id)?.group ?? null;
}
/** Keep the modifiers that exist, at most `max` per group (first wins). */
function cleanModifiers(ids) {
    if (!Array.isArray(ids))
        return [];
    const counts = new Map();
    const out = [];
    for (const id of ids) {
        const group = typeof id === 'string' ? modifierGroupOf(id) : null;
        if (!group || out.includes(id))
            continue;
        const max = exports.MODIFIER_GROUPS.find((g) => g.id === group).max;
        if ((counts.get(group) ?? 0) >= max)
            continue;
        counts.set(group, (counts.get(group) ?? 0) + 1);
        out.push(id);
    }
    return out;
}
