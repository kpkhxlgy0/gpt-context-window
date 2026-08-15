# GPT Context Window for Claude++

[简体中文](README.zh-CN.md)

Configure Claude Desktop's client-side context and automatic-compaction thresholds when Claude routes model traffic
to GPT through a service such as CC-Switch.

## Requirements

- Windows 10 or newer.
- Claude Code Desktop with [Claude++](https://github.com/kpkhxlgy0/ClaudePlusPlus) v0.2.4 or newer.

End users do not need Node.js. Node.js 24 or newer is required only for development and compatibility tests.

## Install

Create only the Claude++ Tweak Junction:

```powershell
pwsh -NoProfile -File .\Inject-ClaudePlusPlus.ps1 -CheckOnly
pwsh -NoProfile -File .\Inject-ClaudePlusPlus.ps1
```

Restart Claude, open **Settings > TWEAKS > GPT Context Window**, enable the configuration, edit the values, and choose
**Save**. Saving does not change the running Claude process. Use **Quit and restart Claude** or fully quit and reopen
Claude manually.

Remove only this Tweak Junction with:

```powershell
pwsh -NoProfile -File .\Uninject-ClaudePlusPlus.ps1 -CheckOnly
pwsh -NoProfile -File .\Uninject-ClaudePlusPlus.ps1
```

Restart Claude after removing the Junction.

## Settings

The internal enable switch is off by default. The fields are prefilled with:

| Setting | Environment key | Default | Validation |
| --- | --- | ---: | --- |
| Maximum context tokens | `CLAUDE_CODE_MAX_CONTEXT_TOKENS` | `272000` | Integer greater than `100000` |
| Auto-compact window tokens | `CLAUDE_CODE_AUTO_COMPACT_WINDOW` | `250000` | Integer at least `100000` and below the maximum |
| Auto-compact threshold | `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` | `85` | Integer from `1` through `100` |

All three values are one atomic group. An invalid or incomplete group is not saved or applied.

## Scope

- Values apply to the Claude process after a full restart and are inherited by all Code and Cowork sessions in that
  launch, including sessions used after switching providers or models.
- The Tweak does not provide per-model or per-session isolation.
- It changes only the managed Claude process environment. It does not modify Windows user/system environment
  variables, the registry, `~/.claude/settings.json`, or Claude account settings.
- CC-Switch GPT server-side compaction is not implemented. The Tweak configures Claude's client-side automatic
  compaction only.

## Recovery

Use any one of these supported paths, then fully restart Claude:

1. Turn off **Enable GPT context configuration** and save.
2. Disable the Tweak globally in Claude++.
3. Run `Uninject-ClaudePlusPlus.ps1`.

Claude++ restores the incoming process environment before a Tweak-requested relaunch and applies no disabled overlay
on the next launch.

## Development

Run standalone and Junction tests:

```powershell
npm test
pwsh -NoProfile -File .\scripts\test\TweakLink.Tests.ps1
```

Validate against a Claude++ source checkout:

```powershell
Set-Location D:\Unity\ClaudePlusPlus
node --import tsx `
  D:\workspace\sgproj\FilePackages\gpt-context-window\scripts\compatibility\validate-claudeplusplus.mjs `
  D:\Unity\ClaudePlusPlus D:\workspace\sgproj\FilePackages\gpt-context-window
```

Expected output:

```text
claudeplusplus-compatibility=passed runtime=0.2.4 tweak=0.1.0
```

## License

[MIT License](LICENSE)
