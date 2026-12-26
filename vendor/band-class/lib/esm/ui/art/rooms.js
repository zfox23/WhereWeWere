/** Band Class art — every room there is, and a student's own: the room, their props, weather and light. */
import { arcade, carnival, festival, space, stage } from './shows';
import { bedroom, cafe, diner, library, studio } from './homes';
import { backroom } from './bar';
import { cabin } from './cabin';
import { castle, square } from './city';
import { centralpark, newyork } from './newyork';
import { tokyo } from './tokyo';
import { barcelona, sanfrancisco, seoul } from './overlooks';
import { capetown, taipei } from './places';
import { club } from './club';
import { themepark } from './coasters';
import { beach, harbor, lighthouse, reef } from './coast';
import { desert } from './desert';
import { subway, train } from './travels';
import { forest, garden, hills, icecave, icefalls, observatory, ruins } from './wild';
import { lisbon, london, montreal } from './abroad';
import { eclipse, lakegeorge, oahu, silenci } from './summits';
import { cave, grandcentral, opera, records, trainshow } from './halls';
import { airfield, fenway, movienight } from './outings';
import { torii } from './gates';
import { blackhole, dyson, elevator, shipyard } from './orbits';
import { highrise, metropolis, neonrain } from './megacities';
import { cylinder, greenship, ringworld } from './habitats';
import { titan } from './titan';
import { glowjungle, marscity } from './worlds';
import { junction } from './junction';
import { tahoe } from './tahoe';
import { ballmachine } from './ballmachine';
import { brooklyn } from './brooklyn';
import { orsay } from './orsay';
import { nursery, pinenest, saloon, skatepark } from './liv';
import { dressRoom } from './props';
import { buildRoom, timeOf } from './stage';
export const ROOMS = {
    bedroom, rooftop: newyork, beach, forest, cafe, train, stage, observatory, cabin, desert, library, garden, subway, lighthouse, diner, harbor, club, arcade, festival, studio, carnival, space, rink: centralpark, square, lanterns: taipei, castle, reef, waterfall: icefalls, hills, ruins, icecave, backroom, skatepark, saloon, nursery, pinenest, themepark, capetown, seoul, barcelona, sanfrancisco, tokyo, lisbon, london, montreal, torii, oahu, silenci, lakegeorge, eclipse, cave, grandcentral, trainshow, opera, records, fenway, airfield, movienight,
    titan, ringworld, cylinder, dyson, elevator, shipyard, blackhole, neonrain, highrise, metropolis, marscity, glowjungle, greenship, orsay, junction, tahoe, brooklyn, ballmachine,
};
export function roomFor(c, pal, seed, frame, visit, time = timeOf(c, visit), things) {
    return buildRoom(ROOMS[c.scene.kit] ?? bedroom, time, pal, seed, frame, visit, (ctx) => dressRoom(ctx, c, things));
}
