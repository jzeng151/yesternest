# Yesternest

A New York City photo journal. Drop in a photo, revisit it full-screen, and write down what was outside the frame. The Explore collection uses [credited CC0 photographs](public/photos/CREDITS.md) and editorial examples, not simulated customer activity.

## Run locally

Use Node 24.14 or later in the Node 24 line with npm.

```sh
npm ci
npm run dev
```

Open the printed loopback URL. The first visit needs no account or third-party keys. Guest photos and notes live in this browser’s IndexedDB on this origin, not in the repository. Clearing site data can erase them. Bookmarks are browser-local. Do not use this as your only copy.

## Private account storage

Open a memory and choose **Save to account**. Sign in or create a username with a unique passphrase. After sign-in, confirm the transfer to the displayed account. Saving a guest memory and signing in alone never upload it. A successful transfer moves the private entry from the browser into your account. Browser-only entries remain visible to anyone using the same browser profile, even after sign-out.

The Node server stores accounts, hashed sessions and original photos in `.data/journal.sqlite` by default. Back up this database and keep it outside `dist` and `public`. Account storage is on the server you run; it is not an external backup service. JPEG, PNG and WebP uploads are limited to 20 MiB and 60 megapixels per image, 250 MiB of photos per account. There is no password reset yet.

`npm run build` then `npm start` serves the app and API together at `http://127.0.0.1:4282`. For a hosted instance, use Node 24 with a single persistent volume (`YN_DATA`), `NODE_ENV=production` and HTTPS, which is required for secure cookies. `HOST` and `PORT` override the address. Do not expose Vite to the public. Plan for backups, account recovery, moderation, and deployment-specific upload/rate limits before opening registration widely.

## Check a production build

```sh
npx playwright install chromium --only-shell
npm run build
npm test
```

Playwright uses an isolated server with an in-memory database at `127.0.0.1:4298`. Tests use the bundled example photos, not a personal camera roll. For a hardware check, try the camera picker and a panorama on an actual phone.
