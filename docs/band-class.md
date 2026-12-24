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
| `?graphics=basic` | One plain canvas, for browsers without the rest. An exported file always uses it |
| `?graphics=auto` | Lets go of a level forced this way |
| `?fps=1` (`?fps=0`) | Shows (hides) the frame rate, the level, and how long painting takes |

In all but basic, looking around runs at the screen's own rate.

To try the rooms out, open **Settings › Debug › All the rooms** (`/toys/band/debug`). It lists every room, and each opens by itself with sliders for the bass, mids, highs, energy, tempo and hour, up to four people, outlines of what can be clicked, and a button that shows what's hidden. Nothing done there is saved.

## What stays in WhereWeWere

Band Class asks its host app for whatever it can't know. A standalone app would have its own version of these:

| File | What it provides |
|---|---|
| `plugins/music/services/bandHost.ts` | The server's half (`BandHost`): people, plays, life data, LLM, jobs, covers and previews; search history and embeddings for the Search Constellation |
| `plugins/music/services/bandData.ts`, `bandLife.ts` | The queries behind it |
| `plugins/music/ui/bandHost.tsx` | The browser's half (`BandUiHost`): API addresses, page frame, links into the app, Export |
| `plugins/music/toys.tsx`, `services/bandNeeds.ts` | The toy's gallery card, public page, and the data it needs |
| `plugins/music/ui/BandSharing.tsx` | Its section in Settings → Sharing |

If a change needs something new from WhereWeWere, add it to the interface in the repo (`src/server/host.ts` or `src/ui/host.ts`) and provide it here. The package must never import WhereWeWere's code.
