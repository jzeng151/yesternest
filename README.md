# Yesternest

Turn a New York City photo memory into an outing by text. Send **START**, then try **A free sunset photo walk in Brooklyn**. The reply includes a place to start, an activity and an alternative if you want one. Try **ANOTHER**, or **GROUP** to look for company. No login or app download is required. The Explore collection uses [credited CC0 photographs](public/photos/CREDITS.md) and editorial examples, not simulated customer activity.

The browser tester and Linq direct messages use the same planner. The tester has its own group pool, separate from phone participants. On the site, open a public memory and choose **Experience this** to start with that particular visit. Your private journal is never a recommendation source.

On Explore, **Find a group** takes you to the planner without sending a message. Choose an outing and select **Check for a group** to see an offer. You still need to confirm with **JOIN** or **CREATE**. Browser plans from `POST /api/brain` include an opaque `planKey`. The browser sends it back on follow-ups so a group request or confirmation can be rejected if another tab has changed the destination or time.

## Run locally

Use Node 24.14 or later in the Node 24 line with npm.

```sh
npm ci
npm run dev
```

Open the printed loopback URL. The first visit needs no account or third-party keys. Guest photos and notes live in this browser’s IndexedDB on this origin, not in the repository. Clearing site data can erase them. Do not use this as your only copy.

Explore counts memories and distinct map locations. Bookmark a memory or choose **Save outing** under a browser plan, then open **Saved → Memories** or **Saved → Outings**. The Saved count combines available bookmarks and outings. Both lists are local to this browser profile, not your account. A saved outing keeps the suggested destination, timing, cost and directions, not the chat or group details. Saving does not join a group.

### Quiet Central Park outings

Try **Somewhere quiet to read** for Strawberry Fields, or **Experience this** on _Autumn at the lake_ for the Ramble. Both walks include a **Still true today** note and an approximate round trip in the directions. The suggested 7–9 am window is an editorial pick, not official quiet hours or a live crowd report. Short or mobility-limited plans skip the walk.

Sources checked December 17, 2026: the Central Park Conservancy’s [Strawberry Fields](https://www.centralparknyc.org/locations/strawberry-fields), [Ramble](https://www.centralparknyc.org/locations/the-ramble) and [early visits and viewpoints](https://www.centralparknyc.org/articles/the-beginners-guide-to-photography-in-central-park) guides. Distances double the one-way OSRM walking estimates for [W 72nd to the Imagine mosaic](https://routing.openstreetmap.de/routed-foot/route/v1/driving/-73.975963,40.7762266;-73.9752029,40.7757306?overview=false&steps=true) and [Bow Bridge to Oak Bridge](https://routing.openstreetmap.de/routed-foot/route/v1/driving/-73.9719075,40.7759305;-73.9716102,40.7786343?overview=false&steps=true) (© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)). The planner makes no live routing requests.

## Connect a Linq number

1. Use the [event sandbox](https://linqapp.com/s/events/merry-shipmas) to get a number and API key. Host `npm run build` then `npm start` behind HTTPS with persistent storage (below). Use a fresh `YN_DATA` directory for a demo, never a copy of your personal journal. Don't tunnel the Vite dev server.
2. In Linq, subscribe to `message.received` on your line. The target is your public origin followed by `/api/linq/webhook?version=2026-02-03`. Copy the signing secret from Linq. See [signature and event documentation](https://docs.linqapp.com/channel/imessage/guides/webhooks/).
3. Set `LINQ_PHONE_NUMBER` (E.164), `LINQ_API_KEY`, `LINQ_WEBHOOK_SECRET` and `PUBLIC_URL` (the public HTTPS origin without a path) on the server. `npm start` also loads a local ignored `.env` if present. Restart after changes. Never put secrets in client-side `VITE_` variables, screenshots or logs.
4. Open `/` on an iPhone, tap the text button and **send START yourself**. The sandbox is inbound-first. Request an outing, check the actual reply and photo on your phone, then check the browser tester and `GET /api/turns` separately. The health check reports configuration, not delivery. Record the real thread for the demo; hide contact details.

`GET /api/health` and `GET /api/turns` are public. `POST /api/brain` accepts JSON with `message` (1–1000 characters) and optionally `storyId`; it returns `reply` and optionally `photo`. Browser context uses a separate seven-day HttpOnly cookie. The live preview retains only the latest five sanitized summaries: no free-form request text, private photos, sender handles or group meeting details. Testers cannot impersonate phone senders through the web API.

**Optional integrations:**

- Text photo capture is off unless `LINQ_MEDIA_HOSTS` lists the exact trusted delivery hostnames used by your Linq environment, separated by commas. Verify them with Linq, not an arbitrary user link. Send one JPEG, PNG or WebP (8 MiB and 24 MP max) with `SAVE PHOTO | private note`. This creates a separate phone journal, not a web account. Anyone controlling the same messaging handle can access it. Send `REVIEW PHOTO` then `REVIEW PHOTO ID` for details. To share, replace ID and title in `PUBLISH PHOTO ID | Central Park | Public title`, review the proposed details and confirm with the code within ten minutes. `UNPUBLISH PHOTO ID` cancels the preview or publication; `DELETE PHOTO ID` removes both versions from this server. Chat and device copies can remain.
- `NEBIUS_API_KEY` and `NEBIUS_MODEL` enable [Token Factory](https://docs.tokenfactory.nebius.com/api-reference/introduction) to suggest approved tags from the current planning request. Without both, or on timeout, planning uses local matching. The model never chooses group actions or reads journal entries. Don't send sensitive information in a planning request.
- In Merry Shipmas, save the production page and Linq number and open **Connect your app**. Set `MS_PROJECT_ID` for `/u.js` and `MS_INGEST_KEY` for [server-side sender counts](https://github.com/nerdconf/shipmas-starter/tree/main/ai-system). Both counters run only in production. Only signed inbound Linq messages use the `linq` channel. The script is integrity-pinned in `server/counter.ts`; review upstream changes before updating the digest. Check the registered origin in a private window and confirm the event counter is live; localhost isn't eligible.

## Cloudflare Workers deployment

Cloudflare Workers Builds automatically deploys `yesternest` on pushes to `main`, including merged pull requests. Preview builds are off. From the repository root, Cloudflare runs `npm run build:cloud` followed by `npx wrangler deploy -c cloud/wrangler.jsonc --keep-vars`. Check **Deployments** in the Worker dashboard for the build result and active version.

To test locally, use a clean checkout with Node 24 and `npm ci`. Run `npm run build:cloud` and `npm run test:cloud` to exercise the browser suite against a local Worker with isolated storage. For a separate instance, choose a unique Worker name in `cloud/wrangler.jsonc` before running `npx wrangler login` and `npm run deploy:cloud`.

Set each of `LINQ_PHONE_NUMBER`, `LINQ_API_KEY`, `LINQ_WEBHOOK_SECRET` and `PUBLIC_URL` with `npx wrangler secret put NAME -c cloud/wrangler.jsonc`. Use the HTTPS Worker origin for `PUBLIC_URL`. Check `/api/health`, `/api/linq/photos/river.jpg`, and the browser tester before changing the Linq subscription. Verify with a real incoming text after switching. Optional counter and model settings above also use Worker secrets.

This demo runs a single SQLite Durable Object for NYC. It starts empty: it does not import local accounts, photos or chat history. The Images binding processes web uploads; editorial JPEGs are generated at build time. The Worker sends photos but does not save incoming text attachments. Monitor storage, image transformation and request quotas before inviting a larger audience. Redeployment retains data; reverting code does not restore a database backup.

## Private account storage

Open a memory and choose **Save to account**. Sign in or create a username with a unique passphrase. After sign-in, confirm the transfer to the displayed account. Saving a guest memory and signing in alone never upload it. A successful transfer moves the private entry from the browser into your account. Browser-only entries remain visible to anyone using the same browser profile, even after sign-out.

The Node server stores accounts, hashed sessions and original photos in `.data/journal.sqlite` by default. Back up this database and keep it outside `dist` and `public`. Account storage is on the server you run; it is not an external backup service. JPEG, PNG and WebP uploads are limited to 20 MiB and 60 megapixels per image, 250 MiB of photos per account. There is no password reset yet.

`npm run build` then `npm start` serves the app and API together at `http://127.0.0.1:4282`. For a hosted instance, use Node 24 with a single persistent volume (`YN_DATA`), `NODE_ENV=production` and HTTPS, which is required for secure cookies. `HOST` and `PORT` override the address. Do not expose Vite to the public. Plan for backups, account recovery, moderation, and deployment-specific upload/rate limits before opening registration widely.

## Share and discover a visit

1. Open a memory you’ve saved to an account and choose **Share**. Write a separate public title and optional note. Neither is copied from your private journal.
2. Pick a named NYC place or neighborhood, an approximate area, or an exact pin. For a custom position, tap the map or explicitly request your current location. Approximate positions are rounded to a 0.01° grid; an area is not a guarantee of anonymity.
3. Search the shared tags. Choose a suggestion or explicitly create a new label. Review the photo, location, text and tags under **Preview** before publishing. The public WebP has no original EXIF or GPS metadata, but faces, signs, captions and exact pins can still identify a place.
4. Copy the public link, or find the visit by tag in **Explore**. **Feed** and **Map** use the same results. The map groups visits at the same coordinates. Visitors don’t need accounts. A loopback link only works on your own machine.
5. Open the private original, then **Share → Unpublish** to remove the public version. Editing the private note does not update the public one. Deleting the original also removes its publication. Revoking a link cannot erase copies people have already saved.

The map uses Leaflet and [OpenStreetMap](https://www.openstreetmap.org/copyright). Opening it requests tiles for the displayed region from OpenStreetMap. The feed, journal and capture work without map tiles. Review the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) before scaling. This build supports one original photo or panorama per memory, not recordings, generated scenes or multi-stop journeys.

## Check a production build

```sh
npx playwright install chromium --only-shell
npm run build
npm run test:server
npm test
```

Playwright uses an isolated server with an in-memory database at `127.0.0.1:4298`. Tests use the bundled example photos, not a personal camera roll. For a hardware check, try the camera picker and a panorama on an actual phone.
