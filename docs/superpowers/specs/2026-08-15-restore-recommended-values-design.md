# Restore Recommended GPT Context Values Design

## Goal

Let users recover the Tweak's recommended GPT context values after editing or forgetting them, without silently
changing persisted startup configuration.

## User Experience

Add a `恢复推荐值` button beside `保存` on the `GPT Context Window` settings page. Clicking it:

- sets the three numeric inputs to `272000`, `250000`, and `85`;
- preserves the current `启用 GPT 上下文配置` checkbox state;
- clears existing field validation messages;
- shows `已恢复推荐值，点击保存后生效`;
- does not invoke Main IPC, persist settings, or alter restart-required state.

The existing `保存` action remains the only path that validates and persists the form. After saving, the existing
restart-required behavior remains unchanged.

## Implementation Boundary

The behavior belongs entirely to the Renderer settings page in `index.js`. It reuses `DEFAULT_SETTINGS` for the three
recommended numeric values while explicitly retaining the current checkbox state. No Claude++ core, manifest, Main
handler, startup-environment snapshot schema, Junction script, or system configuration changes are required.

## Error Handling

Restoring recommended values is synchronous and local, so it has no transport failure state. Any validation errors
currently displayed are cleared because all three recommended numeric values are valid. Persistence errors remain the
responsibility of the subsequent existing save action.

## Verification

Add a Renderer behavior test that first enters non-recommended values and produces a validation error, then clicks
`恢复推荐值` and verifies:

- the three numeric fields contain the literal recommended values;
- the enable checkbox is unchanged;
- field errors are cleared;
- the explanatory message is shown;
- no save IPC call occurred.

Then run the complete Tweak test suite, Junction safety test, and Claude++ source compatibility check.
