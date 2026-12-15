# Yesternest

A New York City photo journal. Drop in a photo, revisit it full-screen, and write down what was outside the frame. The Explore collection uses [credited CC0 photographs](public/photos/CREDITS.md) and editorial examples, not simulated customer activity.

## Run locally

Use Node 24.14 or later in the Node 24 line with npm.

```sh
npm ci
npm run dev
```

Open the printed loopback URL. The first visit needs no account or third-party keys. Guest photos and notes live in this browser’s IndexedDB on this origin, not in the repository. Clearing site data can erase them. Bookmarks are browser-local. Do not use this as your only copy.

## Check a production build

```sh
npx playwright install chromium --only-shell
npm run build
npm test
```

Playwright uses an isolated server at `127.0.0.1:4197`. Tests use the bundled example photos, not a personal camera roll. For a hardware check, try the camera picker and a panorama on an actual phone.
