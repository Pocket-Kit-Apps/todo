# Todo

A small to-do list you can install on a phone. It works offline after the first visit. Every list stays in this browser.

All data stays on your device in IndexedDB (database name `todo`). There is no server, no account, and no tracking.

## Features

- Add, edit, complete, and delete tasks, with large tap targets
- Drag tasks into any order. That order is saved. A due-date view does not change it
- Optional due date and time, with separate styling for overdue, today, and due soon
- Due-soon window you can set to off, 1, 2, 3, 5, or 7 days (default 2)
- Multiple lists: create, rename, delete, and switch
- Repeating tasks: daily, weekly, monthly, or every N days
- Completed tasks hidden until you choose to view, restore, or clear them
- JSON export and import
- Light, dark, and system themes
- Installable offline app (web app manifest and service worker)

A new install starts with one empty list named Tasks. No sample tasks are added.

## Build and run locally

```bash
npm ci
npm run dev
```

The dev server uses the Vite `base` in `vite.config.ts`. With the default base, open `http://127.0.0.1:47321/todo/`.

```bash
npm test
npm run build
npm run serve:pages
```

`npm run build` typechecks and writes the static site to `site/`. `npm run serve:pages` serves that folder at `http://127.0.0.1:47341/todo/`.

## Deploy on GitHub Pages

The default Vite `base` is `/todo/`. Asset paths, the manifest (`id`, `start_url`, `scope`, icons), and the service worker scope all follow that base. That matches a project site whose repository is named `todo` (`https://<owner>.github.io/todo/`).

To publish your own copy under a different repository name:

1. In `vite.config.ts`, set `base` to `/<your-repo>/` (include the leading and trailing slashes). The production service worker is generated from that base.
2. Run `npm ci && npm run build`.
3. Publish the contents of `site/` as the Pages root. `index.html`, `manifest.webmanifest`, `sw.js`, and an empty `.nojekyll` are at the top of `site/`.

Leave the IndexedDB database name as `todo` if this app will be served beside other apps on the same origin and should keep using the same on-device database.

## Status

This project is provided as-is, without warranty, and is not maintained. Issues and pull requests are not monitored. You are welcome to fork it and make your own changes under the MIT license.
