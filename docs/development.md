# Developing Tako Mail

[Overview](../README.md) · [User guide](./guide.md) · [AI actions](./ai-actions.md) · [User stories](./user-stories.md)

## Build from source

Use Node.js 24 and npm. The isolated mail transport tests use OpenSSL 3 from PATH or the standard Git for Windows installation. The desktop commands compile the shared interface and the Electron main process. The first build downloads Electron and the installer tools.

```sh
npm ci
npm run check
npm test
npm run desktop
```

| Command | Purpose |
| --- | --- |
| `npm run check` | Check TypeScript |
| `npm run version:sync` | Copy the version from `package.json` to the lockfile, quick start, README badges and preview download links without bumping or publishing |
| `npm run icons` | Render the two icon drawings as PNGs and a multi-size Windows icon |
| `npm test` | Test cards, lists, reminders, import, migration, account access, background preparation and desktop safeguards |
| `npm run desktop` | Build and launch the desktop client |
| `npm run dist:win` | Create the Windows x64 installer and unpacked app under `output/win` |
| `npm run dev` | Run the web interface on port 5273 |
| `npm run build` | Build the web app and the self-contained `release/Tako Mail.html` |
| `npm start` | Serve the web build on [localhost](http://127.0.0.1:5274/) with IMAP preview |

For the optional local web app, first build it and then run [Start web service.cmd](../release/Start%20web%20service.cmd) on Windows. Use [Open web app.url](../release/Open%20web%20app.url) to return. Restart that service after rebuilding. The offline HTML file needs no server and supports file and paste imports.

## Release checks

The Windows preview uses the version in `package.json`. Older `1.x` builds belong to an earlier numbering scheme. Use publication dates to compare them across the change. The [GitHub latest release endpoint](https://docs.github.com/en/rest/releases/releases#get-the-latest-release) excludes previews.

Before publishing a new build, run `npm run version:sync`, then check the project, run the tests and build from the exact commit you plan to tag. Use one `vX.Y.Z` tag per release. Keep published tags and downloads intact when documentation or code changes on `main`.

From a checkout with tags, compare the GitHub release, remote tag and tagged version in PowerShell.

```powershell
$tag = 'v' + (Get-Content -Raw -LiteralPath package.json | ConvertFrom-Json).version
gh release list --limit 20 --json tagName,publishedAt,isPrerelease,isDraft
gh release view $tag --json url,tagName,isPrerelease,assets
git ls-remote --tags origin "refs/tags/$tag" "refs/tags/$tag^{}"
git rev-parse "$tag^{commit}"
git show "${tag}:package.json" | ConvertFrom-Json | Select-Object version
```

For an annotated tag, use the remote line ending in `^{}` for the commit comparison. Verify the installer, portable ZIP and checksum file against the uploaded asset names, sizes and SHA-256 digests. Check both README download links without signing in.

## Project layout

The desktop app serves only bundled assets on its private application origin. The [main process](../desktop/main.ts) handles mail fetching and validated external handoffs through a [small preload bridge](../desktop/preload.ts). A ChatGPT sign-in temporarily opens an OAuth callback on 127.0.0.1. The app closes it on completion, cancellation or timeout. See the [Electron security guide](https://www.electronjs.org/docs/latest/tutorial/security) and [custom window controls](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar).

| Folder | What is in it |
| --- | --- |
| [`src/design`](../src/design) | The design system: colors, type, controls, icons and motion. `tokens.css` holds every color for light and dark. `real.css` has what only the app needs |
| [`src/shell`](../src/shell), [`src/views`](../src/views), [`src/reader`](../src/reader), [`src/panels`](../src/panels) | The sidebar, the pages, the open email and everything that opens above them |
| [`src/cards`](../src/cards) | The 32 kinds of cards. `spec.ts` is the data, `bodies.tsx` the pictures and controls, `effects.ts` what a click does |
| [`src/live`](../src/live) | Tools made for one email, with their sandbox |
| [`src/demo`](../src/demo) | The sample, in three languages |
| [`src/locale/messages.ts`](../src/locale/messages.ts) | Every text of the interface. The English text is the key. Chinese and Japanese follow in this order |
| [`src`](../src) | [Mail model](../src/model.ts), [parsing](../src/parse.ts), [storage and undo](../src/store.ts), [what is on Today](../src/board.ts), [what finishing does](../src/done.ts), [card requests](../src/prepared.ts) |
| [`desktop`](../desktop) | [Connected mail](../desktop/mail/service.ts), [AI connections](../desktop/ai/service.ts), notifications and the window |
| [`server`](../server) | The optional local web server with a read-only [IMAP preview](../server/imap.ts) |
| [`tests`](../tests) | Tests that run without a browser, a mailbox or a model |

A new text needs an entry in `messages.ts`. TypeScript reports keys that are missing there. One English key never stands for two different Chinese texts.

## Look at the whole interface

`npm run dev` opens the sample. It always plays on the same Monday afternoon, 4 January 2027, so deadlines and reminders look the same every time. What you do is kept in the browser’s IndexedDB. Clear the site data to start again.

To audit an existing capture of the earlier action demo, run `node --experimental-strip-types scripts/replay-actions.mjs "<path-to-capture.html>"`. It reads the stored redacted snapshot, checks program hashes and reports row numbers by outcome. It never contacts the model, opens your mailbox or alters the capture.

## The icon

[`app-icon.svg`](../src/brand/app-icon.svg) is the octopus with the envelope, used from 32 pixels up. [`app-icon-small.svg`](../src/brand/app-icon-small.svg) is the plain octopus for smaller sizes. Edit them in any vector editor and run `npm run icons` to write `public/mark.png`, `public/touch.png` and `desktop/assets/icon.ico`. The web and Windows build commands do the same. The [moving octopus](../src/brand/Octopus.tsx) inside the app is drawn in code.

## Credits

The typeface is [HarmonyOS Sans](../src/design/fonts) by Huawei. Interface icons are [Heroicons](https://heroicons.com) by Tailwind Labs, with motion after [heroicons-animated](https://github.com/Aniket-508/heroicons-animated) ([licenses](../src/design/ICONS-LICENSE.txt)). The sender directory combines [2FA Directory](https://2fa.directory/) by 2factorauth ([license](../src/assets/sender-logos-LICENSE.txt)), Simple Icons and LobeHub. Mail server settings include filtered [Thunderbird ISPDB data](../desktop/mail/ispdb.json) under [MPL 2.0](../desktop/mail/ISPDB-LICENSE.txt). Drawing a picture with Codex uses parts of Orca ([license](../desktop/avatars)). Demo identities, offers and outcomes are fictional. The builds include third-party notices.
