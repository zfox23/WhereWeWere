# Health (Galaxy Watch, Samsung Health, Health Connect)

The Health plugin imports steps, heart rate, distance, calories, workouts, blood oxygen, weight and body composition from your phone automatically. Nothing is exported or imported by hand.

## How the data gets here

Samsung has no cloud API for personal Galaxy Watch data, so the data comes from the phone:

```
Galaxy Watch → Samsung Health (phone) → Android Health Connect (phone)
             → Life Dashboard app (phone, every 15 minutes)
             → POST https://<your-host>/api/v1/webhook/health/<secret>
```

[Life Dashboard](https://github.com/owen282000/life-dashboard-companion-app) is an open-source (MIT) Android app that reads Health Connect and sends it to a webhook. It is free on GitHub and F-Droid and a one-time purchase on Google Play. Any other source that writes to Health Connect (another watch, a scale, Google Fit) arrives the same way.

WWW must be reachable from the phone over HTTPS. The app keeps up to about a week of unsent data, so syncs missed while the server is unreachable catch up later.

## Setup

1. **Samsung Health:** Settings → Health Connect. Allow Samsung Health to share everything.
2. **Sleep stages:** wear the watch to bed with Samsung Health's sleep tracking on. Its hypnogram reaches WWW through Health Connect with no further setup (see [below](#sleep-stages)). Optionally, also turn on Sleep as Android, Settings → Services → Health Connect.
3. **Install Life Dashboard** and grant its Health Connect permissions.
4. **Battery:** set Life Dashboard's battery usage to *Unrestricted*. Otherwise Samsung stops its scheduled syncs.
5. **In WWW:** open **Data → Connections → Health Connect**. Copy the webhook URL, and create a signing secret.
6. **In Life Dashboard,** add a webhook on the Health tab:

   | Setting | Value |
   |---|---|
   | URL | The webhook URL from Data → Health Connect |
   | HMAC signing secret | The signing secret from Data → Health Connect |
   | What to send | Steps, distance, active and total calories, floors, heart rate, oxygen saturation, weight, body fat, lean mass, bone mass, body water, BMR, VO₂ max, exercise, sleep |
   | Data resolution: heart rate | 1 minute |
   | Data resolution: steps, distance, calories, floors | 15 minutes |
   | More → Advanced → Record metadata in payload | On |
   | Daily totals in payload | On (default) |
   | Schedule | Every 15 minutes |

7. Tap **Send test**. Data → Health Connect shows "Last test ping received". Then tap **Sync now**.
8. Run a **backfill** of all data once, to bring in history Health Connect already holds.

The bucket resolutions are recommendations: raw records work too, but every heart rate sample is then stored one by one.

### Reverse proxy

Backfill payloads can be several megabytes. Allow request bodies of at least 10 MB on `/api/v1/webhook/` (nginx: `client_max_body_size`). The bundled client nginx already allows more.

## What you get

- **Timeline:** each workout is an item with a detail page (duration, distance, calories, heart rate through the workout).
- **Home strip and day summaries:** steps under each date. The `/summary/<date>` page adds distance, active calories, average and lowest heart rate, workout time, SpO₂ and weight, a heart rate chart through the day and steps by hour.
- **Profile → Health:** trends for a week, month, 3 months, a year or all time. Shows steps per day, heart rate per day (average and range), workout minutes, weight and SpO₂.
- **Sleep entries:** stages and the watch's overnight heart rate (see below).
- **AI life summary:** a line per day with steps and distance, and one per workout. Heart rate, SpO₂ and body measurements are never sent to the AI provider.

Samsung Health does not share resting heart rate, heart rate variability, skin temperature or respiratory rate with Health Connect, so those are not available. GPS routes are not imported yet. Life Dashboard does not send them; workouts with routes still appear as workouts.

## Sleep stages

Two apps track the same night, and both write it to Health Connect:

| | Sleep as Android | Samsung Health |
|---|---|---|
| Starts and ends the night | When you start and stop tracking | When the watch detects sleep and waking |
| Sessions per night | One | Often several, split where you woke up |
| Stages | Only when it tracked with a watch | Awake, REM, light and deep from the watch |
| Creates WWW sleep entries | Yes (its webhook) | No |

Sleep as Android stays the source of sleep entries, so a night is never counted twice. Health Connect sessions from both apps only add detail to the entry they overlap, whichever arrives first:

- The stages come from one app per night: one that has stages, preferring Samsung Health, then the one covering most of the entry. Samsung Health's split sessions are joined into one night; the gaps between them stay empty.
- The sleep entry page shows minutes of deep, light and REM sleep and time awake, a stage chart (hypnogram) and heart rate through the night, on one time axis that covers both the entry and the stages. It says which app the stages came from.
- The day summary adds deep and REM minutes, compared with your usual night.
- **Profile → Sleep** adds, for the chosen period:
  - Average deep, light, REM and awake time per night, with each one's share of the night.
  - Sleep efficiency (time asleep ÷ time in bed, where time in bed is the Sleep as Android entry).
  - Awakenings per night (awake 5 minutes or more after first falling asleep, including the gaps where Samsung Health split the night), and total time awake after falling asleep.
  - Time to fall asleep: from the start of the sleep entry to the first stage that isn't awake.
  - Charts of the stages per night, deep and REM against your usual amount, a typical night (how often you're in each stage by time after falling asleep), and overnight heart rate (lowest and average). Hover, or slide a finger, over a chart for a night's details.
  - The nights with the most deep sleep and the most REM.

  Stage stats count only nights that have stages; the page says how many of the period's nights that is.

  Stages that don't look like a real night are left out of the stats (and out of the day summary's deep and REM numbers), whatever app they came from. Mostly this is Sleep as Android tracking with the phone, which often stages nonsense when the phone isn't on the bed; its sleep duration still counts. A night with at least 3 hours asleep is left out when deep sleep or REM is over 40% of it, light sleep under 25%, or it has fewer than 2 stage changes an hour. Any night is left out with more than 90 minutes of unbroken deep sleep or REM, or 10+ minutes of REM in the first 30 minutes asleep. The page lists the nights left out and why; the sleep entry still shows their hypnogram. The thresholds are in `PLAUSIBILITY` in `plugins/sleep/services/stages.ts`.

Samsung Health nights that overlap no sleep entry (for example a nap you did not track in Sleep as Android) are stored but not shown.

## Privacy

- Heart rate, SpO₂, weight, workouts and sleep stages are marked personal, so the shareable day image leaves them out unless you include them.
- Raw payloads from the phone are kept only until they are processed. A payload that failed to process keeps its body for **Retry**, for up to 30 days.
- Deleting health data in Data → Manage → Start Over also deletes stored payloads, so nothing comes back afterwards.

## Timezones

Health Connect gives records a UTC offset, not a place. Each record takes the timezone of your latest check-in at or before it, as long as that zone matches the offset the watch recorded. When they disagree (you travelled without checking in), the record keeps a fixed offset such as `Etc/GMT-2`. Data from before your first check-in uses the fallback timezone in Settings → Health.

Steps per day come from Health Connect's own daily totals. Those follow the phone's local day, and Health Connect removes duplicates between the phone and the watch itself.

## Security

The URL contains your personal webhook token. It is shared with Sleep as Android and Plex, and regenerating it in Settings → Account changes all of them; see [accounts](accounts.md#webhook-urls). With a signing secret set, a payload without a valid `X-Signature` is refused with 401. The app keeps refused payloads and delivers them once the secret is fixed.

The signing secret is stored apart from plugin settings and is not included in backups. After restoring a backup, create a new secret and enter it in the app.

## Troubleshooting

- **Nothing received:** check the app's Logs tab. A 404 means the URL (token) is wrong, a 401 the secret, a 413 the proxy body limit.
- **"N payloads failed":** a payload could not be processed. Its body is kept: fix the cause, then use **Retry** in Data → Health Connect.
- **Syncs stop overnight:** the battery setting (step 4 of the setup).
- **No sleep stages:** check that sleep is among the data types Life Dashboard sends, and that Samsung Health shares sleep with Health Connect. Nights received before stages from Samsung Health were kept (December 2026) need a backfill in Life Dashboard to show them.
