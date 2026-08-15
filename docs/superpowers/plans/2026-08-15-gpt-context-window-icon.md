# GPT Context Window Icon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the approved local PNG icon to GPT Context Window and make Claude++ load it through the Tweak manifest.

**Architecture:** Keep the icon as a Tweak-owned root asset and declare it through the existing `iconUrl` manifest field used by Codex++ and Claude++. Add a focused manifest/asset contract test so a missing, oversized, malformed, or incorrectly sized icon fails before release.

**Tech Stack:** PNG, ImageMagick, JSON manifest, Node.js built-in test runner

## Global Constraints

- Use the approved blue-to-violet context-compaction concept without text, letters, numbers, logos, or watermark.
- Store the final asset as a `1024x1024` root-level `icon.png` no larger than 1 MiB.
- Declare the asset exactly as `"iconUrl": "./icon.png"`.
- Do not change Claude++ core, Tweak behavior, or the Tweak version.

---

### Task 1: Ship and declare the GPT Context Window icon

**Files:**
- Create: `icon.png`
- Create: `test/manifest.test.js`
- Modify: `manifest.json`

**Interfaces:**
- Consumes: Claude++ manifest field `iconUrl: string` with a Tweak-relative `./` path.
- Produces: `manifest.iconUrl === "./icon.png"` resolving to a valid `1024x1024` PNG no larger than `1_048_576` bytes.

- [x] **Step 1: Write the failing manifest/asset contract test**

Create `test/manifest.test.js`:

```js
const assert = require("node:assert/strict");
const { readFileSync, statSync } = require("node:fs");
const { resolve } = require("node:path");
const test = require("node:test");

const root = resolve(__dirname, "..");

test("ships the declared 1024px local Tweak icon within Claude++ limits", () => {
  const manifest = JSON.parse(readFileSync(resolve(root, "manifest.json"), "utf8"));
  assert.equal(manifest.iconUrl, "./icon.png");

  const iconPath = resolve(root, manifest.iconUrl);
  const icon = readFileSync(iconPath);
  assert.equal(icon.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(icon.readUInt32BE(16), 1024);
  assert.equal(icon.readUInt32BE(20), 1024);
  assert.ok(statSync(iconPath).size <= 1_048_576);
});
```

- [x] **Step 2: Run the focused test and verify the missing declaration fails**

Run:

```powershell
node --test test/manifest.test.js
```

Expected: FAIL because `manifest.iconUrl` is currently `undefined` instead of `./icon.png`.

- [x] **Step 3: Normalize the approved generated asset and declare it**

Create the project asset from the selected generated preview:

```powershell
magick `
  C:\Users\Admin\.codex\generated_images\019fa18e-c058-74f3-a278-0c6fa2ef7368\exec-a7ddbf1f-a6af-4424-8812-0331b64cd012.png `
  -resize 1024x1024! `
  -strip `
  -define png:compression-level=9 `
  icon.png
```

Add the local asset declaration to `manifest.json` immediately after `githubRepo`:

```json
"iconUrl": "./icon.png",
```

- [x] **Step 4: Run the focused test and verify it passes**

Run:

```powershell
node --test test/manifest.test.js
```

Expected: PASS with one test.

- [x] **Step 5: Run regression and host compatibility verification**

Run:

```powershell
npm test
node --import tsx `
  D:\workspace\sgproj\FilePackages\gpt-context-window\scripts\compatibility\validate-claudeplusplus.mjs `
  D:\Unity\ClaudePlusPlus `
  D:\workspace\sgproj\FilePackages\gpt-context-window
```

Expected:

```text
tests 20
pass 20
fail 0
claudeplusplus-compatibility=passed runtime=0.2.4 tweak=0.1.0
```

- [x] **Step 6: Confirm the icon in Claude++ Settings**

Open Claude++ Settings, select `TWEAKS`, and confirm that `GPT Context Window` shows the approved icon at navigation
size without clipping, missing-image fallback, or loss of the white brace silhouette.

- [x] **Step 7: Commit the implementation**

```powershell
git add -- icon.png manifest.json test/manifest.test.js
git commit -m "feat: add GPT context window icon"
```

### Task 2: Synchronize the icon into the dedicated Settings navigation page

**Files:**
- Modify: `index.js`
- Modify: `test/index.test.js`

**Interfaces:**
- Consumes: the approved root `icon.png` as the visual source and Claude++ `SettingsPage.iconSvg`.
- Produces: a `20x20` SVG containing a `data:image/png;base64,...` image whose decoded PNG is `128x128`.

- [ ] **Step 1: Write the failing Renderer page-icon test**

Add this test after `Renderer registers one settings page and disposes every listener` in `test/index.test.js`:

```js
test("Renderer settings page embeds the 128px Tweak icon for sidebar navigation", () => {
  const fixture = rendererFixture();
  const lifecycle = __test.startRenderer(fixture.api, { documentApi: fixture.document });

  assert.match(fixture.registered.iconSvg, /<svg[^>]*width="20"[^>]*height="20"/);
  const embedded = fixture.registered.iconSvg.match(/href="data:image\/png;base64,([^"]+)"/);
  assert.ok(embedded);
  const icon = Buffer.from(embedded[1], "base64");
  assert.equal(icon.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(icon.readUInt32BE(16), 128);
  assert.equal(icon.readUInt32BE(20), 128);

  lifecycle.stop();
});
```

- [ ] **Step 2: Run the focused test and verify the missing `iconSvg` fails**

Run:

```powershell
node --test --test-name-pattern "Renderer settings page embeds" test/index.test.js
```

Expected: FAIL because the registered page does not yet define `iconSvg`.

- [ ] **Step 3: Generate the exact small data URL from the approved icon**

Run:

```powershell
$sidebarIcon = Join-Path $env:TEMP "gpt-context-window-sidebar.png"
magick icon.png `
  -resize 128x128! `
  -strip `
  -colors 256 `
  -define png:compression-level=9 `
  "PNG8:$sidebarIcon"
$sidebarDataUrl = "data:image/png;base64," + `
  [Convert]::ToBase64String([IO.File]::ReadAllBytes($sidebarIcon))
$sidebarDataUrl.Length
```

Expected: the PNG is exactly `128x128`, about 7,359 bytes, and the complete data URL is about 9,834 characters.

- [ ] **Step 4: Embed the generated literal and expose the page icon**

Add the exact `$sidebarDataUrl` value as a string literal named `TWEAK_ICON_DATA_URL` after `ENVIRONMENT_KEYS` in
`index.js`. Then add this property to the object returned by `createSettingsPage()`:

```js
iconSvg: [
  "<svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" fill=\"none\" ",
  "class=\"icon-sm inline-block align-middle\" aria-hidden=\"true\">",
  `<image width="20" height="20" href="${TWEAK_ICON_DATA_URL}"/></svg>`,
].join(""),
```

Do not load files at runtime, add a second committed icon asset, or request the `filesystem` permission.

- [ ] **Step 5: Run the focused test and verify it passes**

Run:

```powershell
node --test --test-name-pattern "Renderer settings page embeds" test/index.test.js
```

Expected: PASS with the page icon test selected and unrelated tests skipped.

- [ ] **Step 6: Run full regression and host compatibility verification**

Run:

```powershell
npm test
node --import tsx `
  D:\workspace\sgproj\FilePackages\gpt-context-window\scripts\compatibility\validate-claudeplusplus.mjs `
  D:\Unity\ClaudePlusPlus `
  D:\workspace\sgproj\FilePackages\gpt-context-window
```

Expected:

```text
tests 21
pass 21
fail 0
claudeplusplus-compatibility=passed runtime=0.2.4 tweak=0.1.0
```

- [ ] **Step 7: Confirm the dedicated page icon in Claude++ Settings**

Open Claude++ Settings and confirm that the `GPT Context Window` row under `TWEAKS` shows the approved blue-violet
icon instead of the document fallback, without clipping or loss of the brace silhouette.

- [ ] **Step 8: Commit the synchronization**

```powershell
git add -- index.js test/index.test.js
git commit -m "feat: sync GPT icon to settings navigation"
```
