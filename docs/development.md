# Developing Tudo Mail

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
| `npm run icons` | Render the editable SVG as PNGs and a multi-size Windows icon and rebuild the offline editor |
| `npm test` | Test actions, import, migration, account access, background preparation and desktop safeguards |
| `npm run desktop` | Build and launch the desktop client |
| `npm run dist:win` | Create the Windows x64 installer and unpacked app under `output/win` |
| `npm run dev` | Run the web interface on port 5273 |
| `npm run build` | Build the web app and a self-contained HTML file |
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

[Mail decisions](../src/model.ts) · [Message parsing](../src/parse.ts) · [Storage and undo](../src/store.ts) · [Connected mail](../desktop/mail/service.ts) · [One-time preview](../server/imap.ts) · [AI connections](../desktop/ai/service.ts) · [Card validation](../src/prepared.ts) · [Tests](../tests)

## Action walkthrough

To build the native walkthrough locally, run `npm run build` followed by `node scripts/portable.mjs --native-preview`. Open the example under `output/`. All ten messages and the proposed model replies are synthetic. To audit an existing local capture, run `node --experimental-strip-types scripts/replay-actions.mjs "<path-to-capture.html>"`. It reads the stored redacted snapshot, checks program hashes and reports row numbers by outcome. It never contacts the model, opens your mailbox or alters the capture.

## Edit the icon

Open the [offline icon editor](../release/Tudo%20Mail%20图标编辑器.html) in a browser. Switch between **应用图标** for the launcher and **应用内** for the [transparent mascot](../release/previews/mascot.svg). Hover or press the large preview to see the motion. The launcher has its own background colors and shadow. Both views share the envelope and expression. Export a layered SVG and use **打开 SVG** to edit it again. Local drafts stay in the browser.

The [source SVG](../src/brand/app-icon.svg) drives both the launcher and the animated mark. To apply a design, replace that file with the editor export and run `npm run icons`. The web and Windows build commands also regenerate the icon assets. Run `npm run dist:win` to package a new Windows executable. Keep the layer IDs and `data-n` attributes when editing by hand so the editor and the animation can find their parts.

## Credits

The interface icons and the motion of the Tudo Mail mark use [Kubai Icons](https://icons.kubai.design/). The sender directory combines [2FA Directory](https://2fa.directory/) by 2factorauth ([license](../src/assets/sender-logos-LICENSE.txt)), Simple Icons and LobeHub. Boring Avatars generates the fallback patterns. The typeface is Inter. The sample portrait is generated artwork. Demo identities, offers and outcomes are fictional. Mail server settings include filtered [Thunderbird ISPDB data](../desktop/mail/ispdb.json) under [MPL 2.0](../desktop/mail/ISPDB-LICENSE.txt). The builds include third-party notices.
