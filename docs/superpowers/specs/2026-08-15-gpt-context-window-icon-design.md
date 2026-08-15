# GPT Context Window Icon Design

## Goal

Give the GPT Context Window Tweak a distinctive icon that remains recognizable in Claude++ Settings at small sizes
and follows the same local-asset manifest convention as Codex++ and existing Claude++ Tweaks.

## Visual Design

Use the approved first generated concept:

- a rounded-square deep blue-to-violet background;
- a luminous context frame with stacked token blocks;
- two white braces and inward-pointing controls that communicate context compaction;
- no text, letters, numbers, product logos, or watermark;
- a strong centered silhouette that remains legible when rendered as a small Settings navigation icon.

The selected image will be normalized to a `1024x1024` PNG and stored as `icon.png` at the Tweak root.

## Integration Boundary

Add `"iconUrl": "./icon.png"` to `manifest.json`, matching the local icon convention used by Codex++ and the
existing Claude++ Tweaks in this workspace.

Claude++ and the current Codex++ implementation use `SettingsPage.iconSvg` for a registered page's navigation icon;
they do not automatically reuse `manifest.iconUrl` there. Match the existing Feishu to Codex Tweak pattern by
generating a visually identical `128x128` PNG derivative from `icon.png` and embedding that smaller payload as a
data URL in a `20x20` `iconSvg` returned by `createSettingsPage()`. Keep the derivative only in the source data URL;
do not add a second runtime asset. This avoids embedding the 953,480-byte management icon and keeps the dedicated
page icon visually synchronized without changing the Claude++ runtime or applying new behavior to other Tweaks.

No Claude++ runtime, Tweak version, or unrelated functional behavior changes are required.

## Failure Handling

Claude++ already falls back to its default Tweak icon when a declared local icon cannot be loaded. This change does
not add new runtime error handling. Validation must ensure that the manifest remains valid and the referenced PNG is
present and within the existing local-asset size limit.

## Verification

- Validate that `manifest.json` declares `./icon.png`.
- Verify that `icon.png` is a readable `1024x1024` PNG and is no larger than the Claude++ 1 MiB local-asset limit.
- Verify that the registered page exposes a `20x20` `iconSvg` whose embedded Base64 payload decodes to a valid
  `128x128` PNG.
- Run the complete Tweak test suite and the Claude++ compatibility validator.
- Confirm visually in Claude++ Settings that the icon appears beside `GPT Context Window` and remains readable at
  navigation size.
