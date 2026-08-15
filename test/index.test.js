const assert = require("node:assert/strict");
const test = require("node:test");
const tweak = require("../index.js");

const { __test } = tweak;

const defaults = {
  enabled: false,
  maxContextTokens: 272000,
  autoCompactWindow: 250000,
  autoCompactPct: 85,
};

test("exposes disabled defaults and exact startup environment mapping", () => {
  assert.deepEqual(__test.DEFAULT_SETTINGS, defaults);
  assert.deepEqual(__test.toStartupEnvironmentConfig({ ...defaults, enabled: true }), {
    enabled: true,
    variables: {
      CLAUDE_CODE_MAX_CONTEXT_TOKENS: "272000",
      CLAUDE_CODE_AUTO_COMPACT_WINDOW: "250000",
      CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: "85",
    },
  });
});

test("accepts safe base-10 integer settings and normalizes decimal strings", () => {
  assert.deepEqual(__test.validateSettings({
    enabled: true,
    maxContextTokens: "300000",
    autoCompactWindow: "200000",
    autoCompactPct: "90",
  }), {
    ok: true,
    value: {
      enabled: true,
      maxContextTokens: 300000,
      autoCompactWindow: 200000,
      autoCompactPct: 90,
    },
    errors: {},
  });
});

test("rejects the entire request with field-keyed validation errors", () => {
  for (const [name, input, expectedFields] of [
    ["enabled", { ...defaults, enabled: "yes" }, ["enabled"]],
    ["integer", { ...defaults, maxContextTokens: "272000.5" }, ["maxContextTokens"]],
    ["base ten", { ...defaults, maxContextTokens: "2.72e5" }, ["maxContextTokens"]],
    ["maximum floor", { ...defaults, maxContextTokens: 100000 }, ["maxContextTokens"]],
    ["window floor", { ...defaults, autoCompactWindow: 99999 }, ["autoCompactWindow"]],
    ["window relation", { ...defaults, autoCompactWindow: 272000 }, ["autoCompactWindow"]],
    ["percentage low", { ...defaults, autoCompactPct: 0 }, ["autoCompactPct"]],
    ["percentage high", { ...defaults, autoCompactPct: 101 }, ["autoCompactPct"]],
  ]) {
    const result = __test.validateSettings(input);
    assert.equal(result.ok, false, name);
    assert.deepEqual(Object.keys(result.errors), expectedFields, name);
    assert.equal(result.value, undefined, name);
  }
});

test("reads a complete saved startup configuration and rejects malformed saved data", () => {
  const config = __test.toStartupEnvironmentConfig({ ...defaults, enabled: true });
  assert.deepEqual(__test.fromStartupEnvironmentConfig(config), {
    ok: true,
    value: { ...defaults, enabled: true },
    errors: {},
  });
  assert.equal(__test.fromStartupEnvironmentConfig(null), null);
  assert.equal(__test.fromStartupEnvironmentConfig({ enabled: true, variables: {} }).ok, false);
});

test("Main registers three handlers and returns defaults without writing", () => {
  const fixture = mainFixture();

  __test.startMain(fixture.api);

  assert.deepEqual([...fixture.handlers.keys()], ["get-settings", "save-settings", "relaunch"]);
  assert.deepEqual(fixture.handlers.get("get-settings")(), {
    settings: defaults,
    status: fixture.status,
  });
  assert.equal(fixture.saved.length, 0);
  __test.stopMain();
});

test("Main validates atomically before saving and relaunches once", () => {
  const fixture = mainFixture();
  __test.startMain(fixture.api);

  assert.throws(
    () => fixture.handlers.get("save-settings")({ ...defaults, autoCompactPct: 101 }),
    (error) => {
      assert.match(error.message, /invalid/i);
      assert.deepEqual(Object.keys(error.details), ["autoCompactPct"]);
      return true;
    },
  );
  assert.equal(fixture.saved.length, 0);

  const result = fixture.handlers.get("save-settings")({ ...defaults, enabled: true });
  assert.equal(fixture.saved.length, 1);
  assert.deepEqual(fixture.saved[0], __test.toStartupEnvironmentConfig({ ...defaults, enabled: true }));
  assert.equal(result.settings.enabled, true);
  fixture.handlers.get("relaunch")();
  assert.equal(fixture.relaunchCount(), 1);
  __test.stopMain();
});

test("Main rejects a missing startup API and drops old API state on stop", () => {
  const unavailable = mainFixture({ startupEnvironment: undefined });
  __test.startMain(unavailable.api);
  assert.throws(() => unavailable.handlers.get("get-settings")(), /0\.2\.4 or newer/);
  __test.stopMain();
  assert.throws(() => unavailable.handlers.get("get-settings")(), /inactive/);

  const replacement = mainFixture();
  __test.startMain(replacement.api);
  assert.doesNotThrow(() => replacement.handlers.get("get-settings")());
  __test.stopMain();
});

function mainFixture(overrides = {}) {
  const handlers = new Map();
  const saved = [];
  let relaunches = 0;
  const status = {
    saved: null,
    applied: null,
    restartRequired: false,
  };
  const startupEnvironment = {
    getStatus: () => status,
    save(config) {
      saved.push(config);
      return { saved: config, applied: null, restartRequired: true };
    },
    relaunch() {
      relaunches += 1;
    },
  };
  return {
    handlers,
    saved,
    status,
    relaunchCount: () => relaunches,
    api: {
      process: "main",
      ipc: { handle: (channel, handler) => handlers.set(channel, handler) },
      startupEnvironment,
      ...overrides,
    },
  };
}
