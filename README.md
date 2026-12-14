# AniTaro - Anime Streaming Web App

AniTaro is an anime discovery and streaming client built with React 18, Vite, TypeScript,
Tailwind CSS, shadcn/ui, TanStack Query and Supabase.

**AniList is the catalog.** Every search result, list entry, route ID and piece of metadata comes
from the AniList endpoints of the **Kenjitsu API** (`https://kenjitsu.vercel.app`). Streaming
episodes, servers and sources come from a separate provider, resolved per title through AniList
mappings. Kenjitsu is an unofficial, educational aggregator that does not host or distribute
media; its documentation lives at <https://kenjitsu-documentation.vercel.app/docs>.

## Features

- 🎬 **Streaming** — HLS and progressive sources, sub/dub/raw where the provider documents them
- 🔍 **Search** — AniList search with debounced header suggestions and pagination
- 🗂️ **Catalog** — AniList trending, popular, top rated, currently airing, upcoming, seasonal and airing-schedule views
- 🔗 **Mapping-based playback** — AniList ID → provider ID → episodes, servers and sources
- 📋 **Watchlist** — Supabase-backed status tracking, keyed by AniList ID
- 💬 **Comments & notifications** — Supabase-backed per-episode discussions
- 👤 **Profiles & auth** — Supabase auth with AniList-based avatar selection
- ▶️ **Continue watching** — local progress keyed by AniList ID, remembering the provider and episode
- 📱 **PWA support** — installable as a Progressive Web App

## Tech stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query
- **Backend**: Supabase (database, auth, storage)
- **Catalog**: [AniList](https://anilist.co) through the Kenjitsu API
- **Streaming**: Anikoto, AnimeHeaven, Anipm, Anizone, KickAssAnime through the Kenjitsu API
- **Video player**: ArtPlayer with HLS.js (loaded only on watch routes)

## Configuration

| Variable | Description |
|---|---|
| `VITE_API_URL` | Kenjitsu base URL. Defaults to `https://kenjitsu.vercel.app`. |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable (anon) key |
| `VITE_SUPABASE_PROJECT_ID` | Supabase project ID |
| `VITE_STREAM_PROXY_URL` | Optional. Prefix used to route stream URLs through your own same-origin proxy. Leave unset to play API URLs directly. |

No secret keys are used in client code. Copy `.env.example` to `.env` and fill in the Supabase
values.

## Kenjitsu integration

All requests are centralised in `src/lib/kenjitsu/`:

| Module | Responsibility |
|---|---|
| `client.ts` | Base URL, `URL`/`URLSearchParams` construction, path encoding, timeout, abort, retry for safe GETs, `KenjitsuError` |
| `types.ts` | Raw API payload types and UI-normalised models |
| `anilist.ts` | AniList catalog, search, seasons, schedule, details, characters, related titles and provider mappings |
| `normalize.ts` | Streaming normalisation (episodes, servers, sources) and AniList-based routes |
| `anikoto.ts` | Anikoto streaming endpoints (episodes, servers, sources) |
| `providers.ts` | Streaming-only adapters for all five providers |
| `queries.ts` | TanStack Query keys including provider, endpoint and parameters |

`src/lib/api.ts` is the only surface the UI imports.

### AniList catalog

| Route | Used for |
|---|---|
| `GET /api/anilist/anime/search?q=&page=` | Search results |
| `GET /api/anilist/anime/top/:category?page=` | `airing`, `trending`, `popular`, `upcoming`, `rating` |
| `GET /api/anilist/seasons/:season/:year?page=` | Seasonal catalog (`WINTER`/`SPRING`/`SUMMER`/`FALL`) |
| `GET /api/anilist/anime/:date/airingschedule?page=` | Airing schedule (`YYYY-MM-DD`) |
| `GET /api/anilist/anime/:id` | Details, stats, studio, producers, genres |
| `GET /api/anilist/anime/:id/characters` | Characters tab |
| `GET /api/anilist/anime/:id/related` | Related titles |
| `GET /api/anilist/anime/:id/mappings?provider=` | Provider-specific anime ID for one provider |

AniList exposes no genre, A–Z or "recently updated" catalog routes, so those views are not
offered. The catalog is top lists, seasons and the airing schedule only.

### AniList → streaming mapping

Playback never guesses an ID. For a given AniList ID the app queries
`GET /api/anilist/anime/:id/mappings?provider=` for each supported provider and keeps the ones
that resolve:

```json
{
  "data": { "id": 154587, "title": { "romaji": "Sousou no Frieren" } },
  "provider": {
    "id": "frieren-beyond-journey-s-end-c6fbj",
    "name": "Frieren: Beyond Journey's End",
    "provider": "anikoto"
  }
}
```

- A `404` means "this provider has no match", so it is treated as an absent mapping, not an error.
- The mapping's `provider.id` is used **only** with that provider's adapter.
- Preference order when nothing has been chosen: Anikoto, KickAssAnime, Anizone, AnimeHeaven, Anipm.
- The chosen provider is kept in `?provider=` and remembered locally; swapping providers clears the
  episode selection because episode IDs are provider-specific.
- The mappings endpoint accepts `kickassanime` (not `kaa`).

### Streaming providers

| Provider | Prefix | Routes implemented |
|---|---|---|
| Anikoto | `/api/anikoto` | `anime/:id` (episodes), `episode/:episodeId/servers` (sub/dub/raw), `sources/:episodeId?version=&server=` |
| AnimeHeaven | `/api/animeheaven` | `anime/:id` (episodes included), `sources/:episodeId` (no query params) |
| Anipm | `/api/anipm` | `anime/:id/episodes`, `sources/:episodeId?version=sub\|dub` |
| Anizone | `/api/anizone` | `anime/:id` (episodes included), `sources/:episodeId` (no query params) |
| KickAssAnime | `/api/kaa` | `anime/:id` (episodes included), `episode/:episodeId/servers` (composite ID, flat list), `sources/:episodeId` (no query params) |

## Routes

| Path | View |
|---|---|
| `/` | AniList home sections |
| `/anime/:anilistId?provider=` | Details, provider selection, episodes, characters, related |
| `/watch/:anilistId?provider=&ep=` | Player, provider switch, servers, sources, comments |
| `/search?q=&page=` | AniList search |
| `/category/airing`, `/category/trending`, `/category/popular`, `/category/upcoming`, `/category/rating` | AniList top lists |
| `/category/season` | Current AniList season |
| `/schedule?date=&page=` | Airing schedule for a chosen date |

Pagination lives in the URL (`?page=`) for every paginated view.

## Notes on the API contract

- `lastPage` may be `null`; pagination derives `hasNextPage` defensively.
- AniList list payloads omit `episodes` and `score` on some top lists; the UI renders only fields
  the response actually contains rather than inventing values.
- `intro`/`outro` ranges of `0`–`0` are treated as absent.
- Sources are not assumed to be M3U8: `type`, `isM3u8` and the URL extension are all considered.
- The server is always taken from the API response; no provider-specific server name is hard-coded.
  Anikoto only forwards the documented `vidstream-2`, `hd-1` and `hd-2` values; other providers
  expose no server parameter, so the UI does not offer a choice that would have no effect.
- The API returns a `Referer` header hint. Browsers cannot set `Referer`, so it is surfaced in
  `SourcesData.headers` for a deployment proxy instead of being faked.
- Anipm documents sending `headers.Referer` as the **Origin** header, not as `Referer`.
- Subtitles may be `.vtt`, `.srt` or `.ass`; the player passes the matching type instead of always
  assuming VTT.
- `/api/anilist/anime/:id/schedule` is documented but returns 404 on the live API; the working
  documented airing route is `/api/anilist/anime/:date/airingschedule`.

## Development

```sh
npm install
npm run dev
```

Useful checks:

```sh
npm run lint
npm run test
npm run typecheck
npm run build
```

`npm run build` runs Vite and then a bundle-budget check. The budget only counts the
JavaScript reachable through static imports from the entry chunk; lazy route chunks and the
watch-only ArtPlayer/HLS chunks are excluded. The current budget is 240 KB gzip for the
initial JavaScript.

Live API smoke tests are opt-in because they need network access and a working external API.
They exercise the full AniList → mapping → episodes → sources flow:

```sh
npm run test:live
# equivalent direct invocation:
KENJITSU_LIVE=1 npx vitest run src/lib/kenjitsu/__tests__/live.test.ts
```

Ordinary `npm run test` never calls the network; the live suite is skipped unless
`KENJITSU_LIVE=1` is set. Keep live smoke tests out of required pull-request checks because
Kenjitsu and its upstream providers can be unavailable independently of this repository.

## Database

The Supabase schema lives in `supabase/migrations`:

- `profiles` — user profiles
- `watchlist` — watchlist entries and status (AniList ID in `anime_id`)
- `comments`, `comment_reactions`, `comment_mentions` — threaded comments
- `notifications` — replies, likes, mentions, new episodes
- `anime_subscriptions` — new-episode notifications

All tables use Row Level Security. `20261214000000_hardening.sql` adds the indexes used by the
real query patterns (comments by episode, replies by parent, reactions by comment, notifications
by user/date, watchlist by user/date) and closes the notification/mention write paths.

Clients cannot insert notifications or mentions directly. Two `SECURITY DEFINER` functions own
those writes and verify the actor from `auth.uid()`:

- `create_comment_notifications(comment_id, mentioned_user_ids)` — requires the caller to be the
  comment author, validates mentioned profiles, and writes reply/mention notifications;
- `notify_comment_like(comment_id)` — requires an existing like from the caller and never notifies
  the comment author about their own like.

The migration also constrains comment length (2000 characters), requires replies to belong to the
same episode as their parent, scopes comment-image uploads to the uploader's own folder, and caps
the bucket at 5 MB per JPEG/PNG/WebP/GIF file.

Continue-watching progress is stored locally under `continue_watching_v2`, keyed by AniList ID
with the provider and provider episode ID stored alongside it, so it needs no schema change. All
reads and writes go through the guarded storage helper; malformed or unplayable entries are
discarded rather than breaking the page.

## Security and reliability notes

- Only AniList IDs appear in catalog routes. Provider IDs stay inside `?provider=` and `?ep=` and
  are validated before any API call.
- Query retries are one attempt, and only for network, timeout, and 5xx failures. Aborted requests
  and 4xx responses are never retried.
- Home sections settle independently; a failed section leaves the rest of the page usable and
  shows a retry action.
- Route components are lazy-loaded. The watch route is the only place that pulls in ArtPlayer and
  HLS.js, and the PWA precache excludes those chunks. Stream responses are never cached by the
  service worker.

## Known limitations

- The Supabase client uses hand-maintained schema types in
  `src/integrations/supabase/types.ts`. Regenerating them with a newer CLI is fine, but the
  generated relationship metadata has previously failed to infer under `strictNullChecks`, so the
  project keeps `strictNullChecks` off while enabling `noImplicitAny`, unused checks, and the other
  strict-family flags documented in `tsconfig.app.json`.
- `hls.js` is a single ~523 KB minified chunk. It is intentionally lazy and excluded from the
  initial budget; Vite still prints its generic 500 KB chunk warning during the build.
- Live AniList/Kenjitsu results depend on external uptime and provider mappings. A title may have
  no mapping even though its AniList metadata loads.
- Client-side routing needs an SPA fallback to `index.html` on the host (Vite dev/preview already
  provides one). Without it, refreshing `/anime/:id` returns a 404 from the server.
- `VITE_STREAM_PROXY_URL` is optional. No public proxy is used; stream URLs are passed through
  unchanged unless the deployment configures its own same-origin proxy.

## Legal

Kenjitsu is an unofficial, educational aggregator and does not host or distribute media. This
project does not download, rehost, store or DRM-bypass third-party video. Use it in compliance
with applicable law and the terms of the API and upstream providers.
