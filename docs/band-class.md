# Band Class: the separate repo

Band Class (**Data Toys → Band Class**, with its classroom visits, open links and Band Camp) has its own git repo, `band-class`. WhereWeWere runs a built copy of it from `vendor/band-class`. This page is for whoever, person or agent, next changes it. What it does for users is in [Sharing](sharing.md#band-class).

## Where it stands (December 2026)

- **The goal** is a standalone Band Class app, with accounts and friends of its own.
- **What exists** is the first step: all of Band Class as a package that knows nothing about WhereWeWere. It can't run by itself yet. There's no server entry point, sign-up, music import or deployment for it, and WhereWeWere is the only app that hosts it.
- **It isn't the focus.** Work goes into the toys and apps inside WhereWeWere. Don't start on the standalone app unless asked.
- **It stays current by being used.** The repo is the source of the toy WhereWeWere shows, not a fork of it, so improving Band Class here means changing it there. The one way it goes stale is by editing the built copy, or by rebuilding the toy inside `plugins/`.

The repo is on Zach's machine at `~/code/band-class`, and backed up to a private GitHub repo, `zfox23/band-class`. If it isn't on the machine, clone it from there; without access, say so and ask. Don't carry on in `vendor/`.

## Changing Band Class

1. Edit `~/code/band-class/src`, then run `npm test` and `npm run typecheck` there. Its `README.md` explains the design and who may see what.
2. Commit there first (the built copy records which commit it came from), and push, or the backup falls behind.
3. Still there, run `npm run vendor -- ~/WhereWeWere`. It builds, and replaces `vendor/band-class`.
4. In WhereWeWere, run the tests of the join, then commit `vendor/band-class` with whatever else changed:

   ```bash
   (cd client && npx vitest run BandHost)
   (cd server && npx vitest run -c vitest.integration.config.ts music-band)
   ```

New tables or columns go in the repo's `schema.sql` **and** in a new migration in `server/src/db/migrations`: WhereWeWere never runs `schema.sql`. Here, person ids are `UUID`s that reference `users`, and the class itself is in `music_band`.

To see whether the built copy is behind (no output means it's up to date):

```bash
git -C ~/code/band-class log --oneline "$(node -p "require('./vendor/band-class/package.json').builtFrom")"..
```

## Graphics

The rooms, the classroom and Band Camp aim for 60 frames a second or more, and pick how finely to draw by watching how long frames take. What a device settles on is remembered in its browser. **Settings**, at the bottom of a student's page, holds it at High, Medium or Low, or at a mixture of one's own (Custom), on that device; **Pick for me** goes back to watching. To force it, add to any Band Class address (it holds for that tab, over what's chosen in Settings):

| In the address | What it does |
|---|---|
| `?graphics=high` | Everything; what moves is painted up to 60 times a second |
| `?graphics=medium` | The same, painted up to 30 times; one hour fades into the next more simply |
| `?graphics=low` | Up to 20 times, with no sun rays, no shadows and nothing close up at the edges |
| `?graphics=basic` | One plain canvas, for browsers without the rest |
| `?graphics=auto` | Lets go of a level forced this way |
| `?fps=1` (`?fps=0`) | Shows (hides) the frame rate, the level, and how long painting takes |

In all but basic, looking around runs at the screen's own rate.

A toy fills the window, without WhereWeWere's header, and links to one open in a new tab.

To try the rooms out, open **Settings › Debug › All the rooms** (`/toys/band/debug`). It lists every room, and each opens by itself with sliders for the bass, mids, highs, energy, tempo and hour, up to four people, outlines of what can be clicked, and a button that shows what's hidden. Nothing done there touches your class.

### Arranging a room

On a room's debug page:

- **People:** choose from your own students or the stand-ins under **Put somebody in**, then drag them in the picture to stand them anywhere. **Back to the middle** undoes that.
- **Objects:** click one to put it in, then drag it. Click it and press Delete, or use its ×, to take it out. What's painted as part of the room (Tahoe's lodge, its snowman) can't be moved or taken out.
- **Zooming:** scroll, or pinch, to zoom in on the room, and drag to move about in it, as on a student's page. **The whole room** goes back out.
- **Skis and snowboards:** click one in the picture, or in the list, to choose its skin and four colors. **Reroll skin** and **Reroll colors** each pick at random and leave the other alone.
- Whoever stands lower in the picture is in front. Where things are is kept in that browser, for each room.

### A room as a wallpaper

**Export to Wallpaper Engine**, on the same page, saves the room as it is there: its hour, people, objects, and what's switched on. Tick **Show what will be in it** to see and shift the frame. It's the room running live, not a video, so it moves to whatever the computer is playing.

**Day and night go by** has the hour move on by itself, from the one it's at. **Per hour** says how many whole days go by in one: 0 is off, 15 (where it starts) is a whole day in four minutes, and 120, the most, in half a minute. The page runs at the same pace, so what you see is what you get.

1. Unzip it into `wallpaper_engine\projects\myprojects`, so that there's `myprojects\band-class-<room>\project.json`. (Wallpaper Engine doesn't say that it can open a ZIP itself.)
2. Restart Wallpaper Engine. The wallpaper is under **Installed**.
3. Set Wallpaper Engine's frame rate to 60, and see that audio recording is on.

Its settings there: the time of day (or the time it is), day cycles an hour, how strongly it answers music, dancing earlier or later (for wireless headphones), and detail. It takes a few seconds to find a new song's beat, and now and then finds the off-beat. Students' looks are in the files, but not their names or stories.

The code it runs on is built by `client/vite.wallpaper.config.ts`; everything else is in `src/ui/wallpaper` in the Band Class repo.

### Previews: photos and videos to post

**Previews**, on a room's debug page, makes pictures of it for social media, a store page or a link. The list of them is the same for every room; how each is framed is kept for each room. Both are kept in that browser.

- **Open one** to frame it in the room itself: drag the room about, and scroll (or pinch) to zoom. It zooms in whole steps, so every pixel of the art comes out the same size, and out to the edges of what can be painted of the room (1728×720 of its own pixels; the last step may be a half, a little softer). A video that far out takes about two thirds longer to make. People, objects and what's switched on are as you've arranged them, in all of them.
- **Add a preview** has common sizes (widescreen, vertical, feed, square, link card, Workshop icon, 4K, ultrawide). Type any other size, from 64 to 3840 px a side.
- **Photos:** at any hours you like. To add another, set **Hour** at the top of the panel, then **The hour it is now**. PNG, or JPEG where the file has to be small.
- **Video:** 1 to 120 seconds at 24, 30 or 60 frames a second; the hour it starts at; how many days go by (or none); a slow pan (the dashed frames show where it begins and ends); quality, or a largest file size.
- **Perfect loop:** the end runs straight on into the beginning. The length goes to the nearest whole bar at your tempo (15 seconds at 120 bpm becomes 16), days are whole, and a pan goes there and back, so dancing and light come round exactly. What never repeats (skiers, clouds, water) fades over in the last second. Whether it plays round and round is up to wherever you post it.
- **Tempo** is for all the videos. They have no sound: set it to your track's, and when you add the track, line up one of its beats with the start of the video.
- **Export** saves a ZIP of those that are ticked. **The same of all rooms** goes through every room, with a ZIP for each; the browser may ask whether to allow several downloads. A 30-second 1080p video takes under a minute, a 4K one about a minute. Keep the page open.

The browser makes the videos (WebCodecs, H.264), so it has to be one that can, such as Chrome or Edge, on https or localhost. In others there are only photos.

## The classroom

It's lit by the hour it really is where you are. The **Camp** door goes to Band Camp (it's shut for someone who only has your link), and the **Stars** door to the Search Constellation. Most things on the wall answer a touch, and there's something hidden: the clue is on the chalkboard. People, redrafting and Export are under the three dots; the class's name, eras, guests and the rest are in **Settings › Set up your class**.

A click or a tap on somebody opens their page. With sound on, you hear whoever's nearest to the cursor; on a touch screen, drag to move where you're listening from. Songs fade into each other as you go from one student to another, and everyone's playlist carries on while you're listening to somebody else.

## A student's page

- **Edit** and **Settings** are the two icons in the corner of their story. Redrafting them is under those, in edit mode.
- **Show their spaces** lists where they go, when and why. Click one and they're there, until they'd next have gone somewhere anyway (or for good, if they're locked in a room).
- When two or more of them are in the same room, they get talking now and then (up to six times a day, while you've looked at the class in the last three days). If you're there, you see it over their heads. **Get them talking** asks for it now. Your own LLM writes the words.
- **Their journal** has what they've said, with whom, where and when, at home and at Band Camp. **Journal**, in the classroom, has everyone's, by person or by place. It's yours alone unless you share it in **Settings › Set up your class**; then visitors and exports get what your own students said to each other, never what other people's characters said.
- A talk at camp stays in your journal after the camp closes or somebody leaves. If you redraft a student, their old talks stay, marked "before the redraft", and the new version doesn't remember them.
- Scroll or pinch to zoom in on their room, and drag to move about in it.

## Who's who, at Band Camp

**Who's who**, at the top of a camp, has what the characters there make of each other. Choose one of them, and whether to see everybody as they do, or them as everybody does. Tap a name for the whole of it. A character's card shows what they and whoever you're walking think of each other.

- **Ask what they make of each other** says how many requests that is before it starts: one for each character, and one for every five who answer. Ten characters take 12. It only ever writes what's missing, so bringing somebody new costs less.
- Whoever is guessing isn't told the other's story, only what anyone at camp can see and hear. The other's answer, under the guesses, says how near they came.
- When two who've been asked talk, their opinions are looked at again: one request, or two if there's something new to answer. For talks they have by themselves, that's at most six times a day at each camp. Under each opinion is when they last thought about it, and **1 earlier** (or more) opens what they thought before.
- Redrafted students start with no opinions, and nobody has any of them.

## The introduction

What people new to someone's class are told as they look around it. Its owner writes it, in **Settings › Debug**:

- **Prepare the intro writer** has the LLM go through each student's era and decide who asks you what. It only asks. You can also skip this: there are questions without it.
- **Write the intro** takes you to where each thing will be come upon, and shows it as you type. What a student found (a line from your journal, a song, a place, a person) is shown to visitors with their line unless you untick it, and you can reword it first. A student's line that seems to give away that they're all one person is pointed out, never changed.
- **New visitor** shows it to you from the start, as somebody new would see it. In an exported copy it starts over for the next person on the same device.

It's kept in the class itself (`music_band.state.intro`), so it's in backups and stays through redrafts. An exported copy has it as it was when it was exported. How it decides what comes when is in the Band Class repo's README.

## Export

**Export**, in the classroom, saves a ZIP with one folder in it, `band-class/`, to put on any web server that serves plain files. It's a working copy of the class without a server: `index.html`, its code (`app/`), what was recorded of the class (`data/`), and every song and cover by itself (`media/`), fetched when it's wanted. It needs a server because browsers won't start web workers or fetch files from a page opened off a disk.

- To update it, replace the whole folder. The address stays the same, and since files are named after what's in them, nobody is shown an old one.
- It asks for the address so that a link to it can show a picture of the class in messages. Search engines are asked not to list it.
- **Counting visitors:** the code a counter such as [Umami](https://umami.is) gives you for a page's `<head>` goes in the box for it. It's saved to your account, and goes into your exports only. With Umami, the page also tells it what visitors do: whom they listen in on, which songs they play, what they open and touch, and so on (`src/ui/track.tsx` in the Band Class repo). Other people's characters at Band Camp are never named. Umami's session replays show the page's words and buttons, but not the pictures.
- Everyone is always in their own room: students don't go about in an exported copy.
- Each student has five songs to hear. Margin notes are in it, and so is the introduction. Other people's characters at Band Camp are too, unless that's unticked.
- What goes in is decided by `src/ui/snapshot.ts` and `campSnapshot.ts` in the Band Class repo. The folder is made by `client/src/toyExport/site.ts`, from code built by `client/vite.toy-site.config.ts`. Other toys are still exported as one HTML file (`html.ts`).

## What stays in WhereWeWere

Band Class asks its host app for whatever it can't know. A standalone app would have its own version of these:

| File | What it provides |
|---|---|
| `plugins/music/services/bandHost.ts` | The server's half (`BandHost`): people, plays, life data, LLM, jobs, covers and previews; search history and embeddings for the Search Constellation |
| `plugins/music/services/bandData.ts`, `bandLife.ts` | The queries behind it |
| `plugins/music/ui/bandHost.tsx` | The browser's half (`BandUiHost`): API addresses, page frame, links into the app, Export, wallpapers |
| `plugins/music/toys.tsx`, `services/bandNeeds.ts` | The toy's gallery card, public page, and the data it needs |
| `plugins/music/ui/BandSharing.tsx` | Its section in Settings → Sharing |

If a change needs something new from WhereWeWere, add it to the interface in the repo (`src/server/host.ts` or `src/ui/host.ts`) and provide it here. The package must never import WhereWeWere's code.
