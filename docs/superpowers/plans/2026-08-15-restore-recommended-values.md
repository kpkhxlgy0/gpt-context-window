# Restore Recommended GPT Context Values Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a one-click Renderer action that restores the three recommended GPT context values without saving or
changing the enable state.

**Architecture:** Keep the feature entirely inside the existing `GPT Context Window` settings page. The new button
reuses `DEFAULT_SETTINGS` for numeric values, preserves the current checkbox value, clears validation errors, and
leaves persistence and restart state to the existing save flow.

**Tech Stack:** CommonJS JavaScript, Node.js 24 built-in test runner, Claude++ Renderer Tweak settings API.

## Global Constraints

- Button text is exactly `恢复推荐值` and it sits beside `保存`.
- Recommended values are exactly `272000`, `250000`, and `85`.
- Clicking restore preserves `启用 GPT 上下文配置`.
- Clicking restore clears field errors and shows `已恢复推荐值，点击保存后生效`.
- Clicking restore must not invoke IPC, persist configuration, or alter restart-required state.
- Claude++ core, the Tweak manifest, Main handlers, snapshot schema, Junction scripts, system environment, registry,
  and Claude settings remain unchanged.
- Work stays on the existing `feature/gpt-context-window` branch; do not create a worktree, tag, push, publish, or
  add the Tweak to Perforce.

---

## File Structure

- Modify `test/index.test.js`: protect the user-visible reset behavior and absence of persistence.
- Modify `index.js`: add the Renderer button and local form reset handler.

### Task 1: Add the local recommended-value restore action

**Files:**
- Modify: `test/index.test.js`
- Modify: `index.js`

**Interfaces:**
- Consumes: `DEFAULT_SETTINGS`, the existing Renderer field elements, `clearErrors()`, and the local `message` node.
- Produces: a `恢复推荐值` button with `data-testid="restore-recommended"` and a synchronous click handler.

- [ ] **Step 1: Write the failing Renderer behavior test**

Add this test beside the other Renderer form tests:

```js
test("Renderer restores recommended values without saving or changing enable state", async () => {
  const fixture = rendererFixture();
  const page = __test.createSettingsPage(fixture.api, { documentApi: fixture.document });
  const dispose = page.render(fixture.root);
  await fixture.flush();
  fixture.get("enabled").checked = true;
  fixture.get("max-context-tokens").value = "310000";
  fixture.get("auto-compact-window").value = "270000";
  fixture.get("auto-compact-pct").value = "101";
  await fixture.get("save").dispatch("click");
  assert.match(fixture.get("auto-compact-pct-error").textContent, /1 到 100/);

  await fixture.get("restore-recommended").dispatch("click");

  assert.equal(fixture.get("enabled").checked, true);
  assert.equal(fixture.get("max-context-tokens").value, "272000");
  assert.equal(fixture.get("auto-compact-window").value, "250000");
  assert.equal(fixture.get("auto-compact-pct").value, "85");
  assert.equal(fixture.get("auto-compact-pct-error").textContent, "");
  assert.equal(fixture.get("message").textContent, "已恢复推荐值，点击保存后生效");
  assert.equal(fixture.calls.filter((call) => call[0] === "save-settings").length, 0);
  dispose();
});
```

This test catches a missing/wrong reset value, accidentally toggling enable, retaining stale validation errors, or
silently saving from the restore action.

- [ ] **Step 2: Run the focused test and verify the expected failure**

Run:

```powershell
node --test --test-name-pattern="Renderer restores recommended" test/index.test.js
```

Expected: FAIL with `missing restore-recommended`, proving the new behavior is absent.

- [ ] **Step 3: Implement the minimum Renderer behavior**

Create the button beside the existing save button:

```js
const restoreRecommendedButton = settingsElement(
  documentApi,
  "button",
  "text-sm text-token-text-link-foreground hover:underline cursor-interaction",
  "恢复推荐值",
);
restoreRecommendedButton.type = "button";
restoreRecommendedButton.dataset.testid = "restore-recommended";
actions.append(saveButton, restoreRecommendedButton);
```

After `clearErrors` is defined, add the local handler and register it through the existing listener cleanup mechanism:

```js
const restoreRecommended = () => {
  setSettings({ ...DEFAULT_SETTINGS, enabled: enabled.checked });
  clearErrors();
  message.textContent = "已恢复推荐值，点击保存后生效";
};

listen(saveButton, "click", saveSettings);
listen(restoreRecommendedButton, "click", restoreRecommended);
```

Do not call `api.ipc.invoke`, `renderStatus`, or any Main handler from this action.

- [ ] **Step 4: Run focused and complete Tweak tests**

Run:

```powershell
node --test --test-name-pattern="Renderer restores recommended" test/index.test.js
npm test
```

Expected: the focused test PASSes and the complete suite reports 19 tests, 0 failures.

- [ ] **Step 5: Commit the behavior and regression test**

```powershell
git add index.js test/index.test.js
git diff --cached --check
git commit -m "feat: restore recommended GPT context values"
```

### Task 2: Re-run compatibility and verify the live settings page

**Files:**
- Verify only.

**Interfaces:**
- Consumes: the current Tweak Junction and Claude++ 0.2.4 source compatibility harness.
- Produces: automated and user-confirmed evidence for the new action.

- [ ] **Step 1: Run standalone and cross-repository gates**

```powershell
Set-Location D:\workspace\sgproj\FilePackages\gpt-context-window
npm test
pwsh -File scripts/test/TweakLink.Tests.ps1
Set-Location D:\Unity\ClaudePlusPlus
node --import tsx `
  D:\workspace\sgproj\FilePackages\gpt-context-window\scripts\compatibility\validate-claudeplusplus.mjs `
  D:\Unity\ClaudePlusPlus `
  D:\workspace\sgproj\FilePackages\gpt-context-window
```

Expected: 19 Node tests PASS, Junction safety PASSes, and compatibility prints exactly:

```text
claudeplusplus-compatibility=passed runtime=0.2.4 tweak=0.1.0
```

- [ ] **Step 2: Confirm clean branch state**

```powershell
Set-Location D:\workspace\sgproj\FilePackages\gpt-context-window
git status --short --branch
```

Expected: only `## feature/gpt-context-window` is printed.

- [ ] **Step 3: Verify the live Renderer behavior**

Open `Settings > TWEAKS > GPT Context Window`, enter non-recommended numeric values, preserve either enable state, and
click `恢复推荐值`. Confirm the values become `272000 / 250000 / 85`, the enable state does not change, and the page
shows `已恢复推荐值，点击保存后生效`. Reopen the page before saving and confirm the previously persisted values return,
proving restore did not save automatically.
