# Sharing

People with accounts on the same WhereWeWere can share their timelines with each other: check-ins, Immich photos, and (from those) when they were together.

## Sharing your data

In **Settings → Sharing → Share with someone**, type the other person's username (usernames aren't listed anywhere, so ask them) and choose what to share:

- **All data**: every kind of check-in, including kinds added later, your Immich photos and your location history.
- **Check-ins**: or just the kinds you tick (Mood, Music, Location, …).
- **Immich photos**: your whole Immich library. The server fetches the photos with your key; the other person never sees your key and can't change anything in Immich.
- **Location history**: the history you imported from Google Timeline (Data → Import → Location). It's only used to work out when you were together: they see distances and times, never the history itself or where you were.

Sharing is one way: to see theirs, they share with you. They see what you share in full and read-only (notes on those check-ins included), from all of your history, until you **Stop sharing**. You can **Change** what you share at any time. If either account is disabled, the share pauses.

## Data shared with you

When someone shares with you, they appear under **Settings → Sharing → Shared with you**, switched off. Turn on **Show their check-ins** and/or **Show their photos** (these are the defaults; the Home filters can switch them for a while, and the 3D timeline's filters under **Shared with me** change them). **Remove** deletes a share someone gave you; they would have to share again.

Their check-ins and photos carry a small dot with their initial, in a colour of their own.

### Home timeline

- Their check-ins merge into your feed and follow the same type filters and search. Tapping anything on their card opens a read-only page for the check-in, with the photos they took around it.
- Their photos appear under their check-ins, and also on your own check-ins when they took photos around the same time **and you were together then** (see [Together](#together)).
- Your own photos likewise appear on their check-ins when you were together then, marked with your dot ("Yours"). A photo already on one of your shown cards isn't repeated.
- The filters' **People** section has **Check-ins** and **Photos** switches for **You** and for each person who shares with you. They're a temporary view: they go in the page address (so Back and Forward keep them) and count as filters (**Clear all** resets them). A fresh visit is back to what **Settings → Sharing** says (your own data is always on by default). Hiding your check-ins also hides their photos that were on your cards; your photos still show on their cards when you were together.

### 3D timeline

- Each person you show gets their own track beside yours, with lanes for the types they share (and their heart rate, sleep stages and album covers when they share Health, Sleep or Music) and their photos floating around it.
- Their track's distance from yours follows how near you really were to each other (on a log scale). When you were far apart, or there's nothing to go on, it sinks deep below yours and fades into the fog. Around the times you were together it runs level and right alongside, staying there for six hours either side (and all the way between together times up to a day apart), then easing down gently over a day (and up the same way before).
- Your photos stay up around your own track; theirs sink with theirs. Photos are framed white when they're yours and in the person's colour when they're theirs.
- Their lanes are in the colours they picked in **Settings > Display > 3D Timeline** (yours are in yours), so everyone's track looks the way its owner chose. A person who never picked any shows their lanes coloured by check-in type.
- **Whose timeline** (top bar) puts anyone's track in the middle, the one the camera follows, with yours beside it.

### Together

"Together" means within about 250 m of each other at about the same time (within about 30 minutes). It's worked out from:

- location check-ins (the venue's position), yours and theirs if they share Location,
- photo locations (GPS in the photo's EXIF), yours and theirs if they share Immich photos, and
- imported location history (Google Timeline), yours and theirs if they share Location history.

A sighting counts for a while, not just its moment: after a check-in you're taken to still be there until you're seen more than 250 m away, for up to 8 hours; a photo counts for 45 minutes, a location-history point for 30 minutes, and a location-history visit for exactly as long as it lasted. So if you checked in at home and they took a photo there two hours later, you were together then.

Only what someone shares with you is used, and the server only ever hands out distances, times and the names of venues either of you checked in at, never coordinates. Photo locations come from Immich's metadata search, which the `asset.read` API key permission already covers.

Time together shows up in three places:

- the 3D timeline, as described above;
- **Profile → Together**: time together, days, longest stretch, hours per month, top places and recent times with each person;
- the **Here with** box on check-ins: people who were with you at that time are offered as one-tap companions.

## Band Class

Band Class (**Data Toys → Band Class**) has sharing of its own, separate from everything above.

- **Your classroom.** On the toy's **People** page, invite someone by username. Once they accept, and while **Let the people I've invited in** is on (it's off to begin with; it's also in **Settings → Sharing**), they can look round your classroom, listen, read your students' stories, see which room each student is in just now and why, and sign the guestbook. Stories are fiction inspired by your notes, places, moods, calendar and other records, hard times included, with real names and places kept out, but read them before you invite people. They see your margin notes (with anything taped in them after an interview: places, trips, songs, lines from your notes and people's names, with what you wrote about each), and the listening data behind each student, only if you tick that in **Settings → Set up your class** (an open link has a tick of its own). It's one way: to visit theirs, they invite you.
- **A link for anyone.** Choose which students it shows, and whether their stories and margin notes come too (both off to begin with). (Without them, it doesn't say why a student is in a room; students you leave out never turn up in one.) Whoever has the link sees those without an account, and only how many others there are. It works wherever your WhereWeWere can be reached: on a home network or VPN, only there. Switching it off ends it for good; a new link has a new address. To show the class to someone outside, **Export** saves a copy to put on a web server.
- **Band Camp.** Anyone can start a camp and invite people; each brings up to five of their characters. Everyone at a camp sees a short card for each: name, title, years, top songs, and what two characters have in common. That includes people you haven't invited to your classroom, and a character's page still opens only for those you have. The characters wander, take turns playing one song at a time for the whole camp, and get talking whether or not anyone's there. With the sound on you hear it from the middle of your view: the music from the stage, softer and more muffled the further off you look, with the fire, the lake, the woods, birds or crickets by the time of day, clapping after a song, wordless voices, and your character's footsteps around you.
- **Conversations** are written by the host's LLM, and everyone at the camp can read them. It's told a character's name, title, moods, years and music. For each character you bring, you can tick what else may come up (all off to begin with): their story, their place in your universe, what their era felt like, listening habits, books, films and games, activities (never where), and trips and cities. **Trips and cities are disguised first**, by your own LLM, as places in an invented world; the host's LLM never gets the real names, and a line that says one is cut. Margin notes, other notes, the calendar, moods by the month and the people you were with are never sent.
- **What they make of each other.** In **Who's who**, at a camp, anyone there can ask every character what they think of the others: who the other is to them, and what they'd guess the other likes and can't stand. The host's LLM writes it, and everyone at the camp can read it. It draws on the same ticks as conversations. A character's story is used for what they think and how they answer, never told to whoever is guessing about them. They can be blunt about each other. When two talk, what they think may change; earlier opinions are kept, with dates. The host, or either character's owner, can take one out. Opinions aren't in journals, backups or exports.
- **Classmates talk too.** Two characters from one class share a universe and talk about their lives in it. You can walk one of yours up to another. They don't know that one person is behind them both, though once in a while one finds the other oddly familiar.
- Characters who are together also talk by themselves, up to 12 times a day and at least an hour apart, at camps someone has looked at in the last three days. Where several people have brought characters, about a quarter of these are between classmates.
- **The introduction.** If you've written one (see [Band Class](band-class.md#the-introduction)), the people you've invited, anyone with the link and anyone with an exported copy get it the first time they look around. It has your own words and your contact link in it.
- **Exports.** What Export saves includes the camp you're at (the one with the most characters, if there are several), running by itself. It holds everyone's characters there, yours and other people's: name, title, years, look, top five songs, one 30-second preview, what they have in common with yours, and the last three conversations. No stories but your own, and nobody's account or username (only the ZIP's name has yours, with the time it was saved: `band-class-<username>-2026-12-23-154207.zip`). Other people's characters can be left out when you export. Anyone at a camp can save such a copy, and anyone who has its address can read all of it, so ask the others before putting one online.
- Leaving a camp takes your characters, their conversations and every opinion by or about them with you.

- **The Search Constellation is yours alone.** If you've imported your Google Search history (**Data → Import → Google Activity**), Band Class has a night sky where each search is a star. Nobody else ever sees it. People you've invited, anyone with a link and exported copies get a made-up sky in its place, which says it's an example; it's the same for everyone, so it doesn't tell them whether you have a real one. You see the made-up one too until you've imported your searches. Deleting a star deletes the search, and importing the same history again doesn't bring it back. The sky is in your backups.

Invites, notes and camps aren't in backups (your own class is).

## Location history (Google Timeline)

**Data → Import → Location → Google Timeline** takes a Google Timeline export: the Takeout `.zip` (`Records.json` and `Semantic Location History`) or the `.json` the Google Maps app exports from your phone (Android or iOS), up to 500 MB. The upload is read in the background, so a large export shows progress.

- Everywhere it says you were becomes your **location history**: raw positions thinned to about one every 5 minutes while you stay put (more often when moving; fixes less accurate than 500 m are left out), positions along trips, and place visits with their start and end. It isn't shown as check-ins; it feeds "together" above and the time zone of imports that carry none (music scrobbles, note files). Importing a newer or overlapping export merges, skipping what's already there. Data → Import → Location shows how much you have and can delete it all.
- **Named place visits** (not Home or Work) can become location check-ins. Visits at a venue that already exists are ticked; new places are unticked (one box ticks all or none); visits during a check-in you already have nearby can't be ticked. New venues remember Google's place id, so later imports, including phone exports (which have no place names), find them again.
- **Keep the export as a note** (unticked by default) attaches the uploaded file to a new note, with a summary of what was and wasn't imported. Note attachments are in backups.

Location history is in backups (as `plugins/location/location_history.ndjson.gz`) and is removed by start-over.

