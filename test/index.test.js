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

test("Renderer registers one settings page and disposes every listener", async () => {
  const fixture = rendererFixture();

  const lifecycle = __test.startRenderer(fixture.api, { documentApi: fixture.document });
  assert.equal(fixture.registered.id, "gpt-context-window");
  assert.equal(fixture.registered.title, "GPT Context Window");
  const disposeRender = fixture.registered.render(fixture.root);
  await fixture.flush();

  disposeRender();
  lifecycle.stop();

  assert.equal(fixture.unregisterCount(), 1);
  assert.equal(fixture.document.activeListenerCount(), 0);
});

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

test("Renderer first load shows disabled defaults and all environment keys without saving", async () => {
  const fixture = rendererFixture();
  const page = __test.createSettingsPage(fixture.api, { documentApi: fixture.document });
  const dispose = page.render(fixture.root);
  await fixture.flush();

  assert.equal(fixture.get("enabled").checked, false);
  assert.equal(fixture.get("max-context-tokens").value, "272000");
  assert.equal(fixture.get("auto-compact-window").value, "250000");
  assert.equal(fixture.get("auto-compact-pct").value, "85");
  assert.equal(fixture.root.textContent.includes("CLAUDE_CODE_MAX_CONTEXT_TOKENS"), true);
  assert.equal(fixture.root.textContent.includes("CLAUDE_CODE_AUTO_COMPACT_WINDOW"), true);
  assert.equal(fixture.root.textContent.includes("CLAUDE_AUTOCOMPACT_PCT_OVERRIDE"), true);
  assert.equal(fixture.get("applied-status").textContent, "当前使用原始环境");
  assert.equal(fixture.calls.filter((call) => call[0] === "save-settings").length, 0);
  dispose();
});

test("Renderer field validation blocks IPC save and reports only the invalid field", async () => {
  const fixture = rendererFixture();
  const page = __test.createSettingsPage(fixture.api, { documentApi: fixture.document });
  const dispose = page.render(fixture.root);
  await fixture.flush();
  fixture.get("auto-compact-pct").value = "101";

  await fixture.get("save").dispatch("click");

  assert.equal(fixture.calls.filter((call) => call[0] === "save-settings").length, 0);
  assert.match(fixture.get("auto-compact-pct-error").textContent, /1 到 100/);
  assert.equal(fixture.get("max-context-tokens-error").textContent, "");
  dispose();
});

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
  const callsBeforeRestore = fixture.calls.length;

  await fixture.get("restore-recommended").dispatch("click");

  assert.equal(fixture.get("enabled").checked, true);
  assert.equal(fixture.get("max-context-tokens").value, "272000");
  assert.equal(fixture.get("auto-compact-window").value, "250000");
  assert.equal(fixture.get("auto-compact-pct").value, "85");
  assert.equal(fixture.get("auto-compact-pct-error").textContent, "");
  assert.equal(fixture.get("message").textContent, "已恢复推荐值，点击保存后生效");
  assert.equal(fixture.calls.length, callsBeforeRestore);
  dispose();
});

test("Renderer saves normalized values and keeps restart-required visible after Later", async () => {
  const fixture = rendererFixture({
    onSave(settings) {
      const config = __test.toStartupEnvironmentConfig(settings);
      return {
        settings,
        status: { saved: config, applied: null, restartRequired: true },
      };
    },
  });
  const page = __test.createSettingsPage(fixture.api, { documentApi: fixture.document });
  const dispose = page.render(fixture.root);
  await fixture.flush();
  fixture.get("enabled").checked = true;
  fixture.get("max-context-tokens").value = "300000";

  await fixture.get("save").dispatch("click");

  const saveCall = fixture.calls.find((call) => call[0] === "save-settings");
  assert.deepEqual(saveCall[1], {
    enabled: true,
    maxContextTokens: 300000,
    autoCompactWindow: 250000,
    autoCompactPct: 85,
  });
  assert.equal(fixture.get("restart-status").textContent, "重启后生效");
  assert.equal(fixture.get("restart-actions").hidden, false);
  await fixture.get("later").dispatch("click");
  assert.equal(fixture.get("restart-status").textContent, "重启后生效");
  assert.equal(fixture.get("restart-actions").hidden, true);
  dispose();
});

test("Renderer hides restart controls when saved and applied match", async () => {
  const applied = __test.toStartupEnvironmentConfig({ ...defaults, enabled: true });
  const fixture = rendererFixture({
    initial: {
      settings: { ...defaults, enabled: true },
      status: { saved: applied, applied, restartRequired: false },
    },
  });
  const page = __test.createSettingsPage(fixture.api, { documentApi: fixture.document });
  const dispose = page.render(fixture.root);
  await fixture.flush();

  assert.match(fixture.get("applied-status").textContent, /本次启动已应用/);
  assert.equal(fixture.get("restart-status").hidden, true);
  assert.equal(fixture.get("restart-actions").hidden, true);
  dispose();
});

test("Renderer invokes relaunch exactly once", async () => {
  const fixture = rendererFixture({
    initial: {
      settings: defaults,
      status: {
        saved: __test.toStartupEnvironmentConfig(defaults),
        applied: null,
        restartRequired: true,
      },
    },
  });
  const page = __test.createSettingsPage(fixture.api, { documentApi: fixture.document });
  const dispose = page.render(fixture.root);
  await fixture.flush();

  await fixture.get("restart").dispatch("click");

  assert.equal(fixture.calls.filter((call) => call[0] === "relaunch").length, 1);
  dispose();
});

test("Renderer contains load, save, and relaunch failures with sanitized Chinese messages", async () => {
  const loadFailure = rendererFixture({ fail: { "get-settings": new Error("load detail") } });
  const loadPage = __test.createSettingsPage(loadFailure.api, { documentApi: loadFailure.document });
  const disposeLoad = loadPage.render(loadFailure.root);
  await loadFailure.flush();
  assert.match(loadFailure.get("message").textContent, /加载失败：load detail/);
  disposeLoad();

  const saveFailure = rendererFixture({ fail: { "save-settings": new Error("save detail") } });
  const savePage = __test.createSettingsPage(saveFailure.api, { documentApi: saveFailure.document });
  const disposeSave = savePage.render(saveFailure.root);
  await saveFailure.flush();
  await saveFailure.get("save").dispatch("click");
  assert.match(saveFailure.get("message").textContent, /保存失败：save detail/);
  disposeSave();

  const restartFailure = rendererFixture({
    initial: {
      settings: defaults,
      status: {
        saved: __test.toStartupEnvironmentConfig(defaults),
        applied: null,
        restartRequired: true,
      },
    },
    fail: { relaunch: new Error("restart detail") },
  });
  const restartPage = __test.createSettingsPage(restartFailure.api, { documentApi: restartFailure.document });
  const disposeRestart = restartPage.render(restartFailure.root);
  await restartFailure.flush();
  await restartFailure.get("restart").dispatch("click");
  assert.match(restartFailure.get("message").textContent, /重启失败：restart detail.*手动退出/s);
  disposeRestart();
});

test("Renderer cleanup prevents a late load from mutating removed UI", async () => {
  let resolveLoad;
  const load = new Promise((resolve) => { resolveLoad = resolve; });
  const fixture = rendererFixture({ load });
  const page = __test.createSettingsPage(fixture.api, { documentApi: fixture.document });
  const dispose = page.render(fixture.root);
  assert.equal(fixture.get("message").textContent, "正在加载设置…");

  dispose();
  resolveLoad({ settings: defaults, status: fixture.initial.status });
  await fixture.flush();

  assert.equal(fixture.get("message").textContent, "正在加载设置…");
  assert.equal(fixture.document.activeListenerCount(), 0);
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

function rendererFixture(options = {}) {
  const document = new FakeDocument();
  const root = document.createElement("div");
  const calls = [];
  const initial = options.initial || {
    settings: defaults,
    status: { saved: null, applied: null, restartRequired: false },
  };
  let registered;
  let unregisters = 0;
  const api = {
    process: "renderer",
    settings: {
      registerPage(page) {
        registered = page;
        return { unregister: () => { unregisters += 1; } };
      },
    },
    ipc: {
      async invoke(channel, ...args) {
        calls.push([channel, ...args]);
        if (options.fail?.[channel]) throw options.fail[channel];
        if (channel === "get-settings") return options.load || initial;
        if (channel === "save-settings") {
          return options.onSave
            ? options.onSave(args[0])
            : { settings: args[0], status: initial.status };
        }
        if (channel === "relaunch") return undefined;
        throw new Error(`Unexpected channel: ${channel}`);
      },
    },
  };
  return {
    api,
    document,
    root,
    calls,
    initial,
    get registered() { return registered; },
    unregisterCount: () => unregisters,
    get: (testId) => {
      const element = root.querySelector(`[data-testid="${testId}"]`);
      assert.ok(element, `missing ${testId}`);
      return element;
    },
    async flush() {
      await new Promise((resolve) => setImmediate(resolve));
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

class FakeDocument {
  constructor() {
    this.elements = [];
  }

  createElement(tagName) {
    const element = new FakeElement(this, tagName);
    this.elements.push(element);
    return element;
  }

  activeListenerCount() {
    return this.elements.reduce((count, element) => count + element.listenerCount(), 0);
  }
}

class FakeElement {
  constructor(document, tagName) {
    this.ownerDocument = document;
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.listeners = new Map();
    this._textContent = "";
    this.value = "";
    this.checked = false;
    this.hidden = false;
    this.disabled = false;
    this.className = "";
  }

  append(...children) {
    this.children.push(...children);
  }

  set innerHTML(_value) {
    this.children = [];
    this._textContent = "";
  }

  get textContent() {
    return this._textContent + this.children.map((child) => child.textContent).join("");
  }

  set textContent(value) {
    this._textContent = String(value || "");
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) || new Set();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type, listener) {
    this.listeners.get(type)?.delete(listener);
  }

  async dispatch(type) {
    for (const listener of this.listeners.get(type) || []) {
      await listener({ currentTarget: this, target: this, preventDefault() {} });
    }
  }

  listenerCount() {
    return [...this.listeners.values()].reduce((count, listeners) => count + listeners.size, 0);
  }

  querySelector(selector) {
    const match = /^\[data-testid="([^"]+)"\]$/.exec(selector);
    if (match && this.dataset.testid === match[1]) return this;
    for (const child of this.children) {
      const found = child.querySelector?.(selector);
      if (found) return found;
    }
    return null;
  }
}
