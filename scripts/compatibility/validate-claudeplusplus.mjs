import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

function silentLog() {
  return { debug() {}, info() {}, warn() {}, error() {} };
}

function rendererFixture(manifest) {
  let page;
  let unregisters = 0;
  return {
    api: {
      manifest,
      process: "renderer",
      storage: { get: (_key, fallback) => fallback, set() {}, delete() {}, all: () => ({}) },
      log: silentLog(),
      settings: {
        registerPage(value) {
          page = value;
          return { unregister: () => { unregisters += 1; } };
        },
      },
      ipc: { on: () => () => {}, send() {}, invoke: async () => ({}) },
      fs: {
        dataDir: "<compatibility>",
        read: async () => "",
        write: async () => {},
        exists: async () => false,
      },
    },
    get page() { return page; },
    get unregisters() { return unregisters; },
  };
}

function mainIpcBridge() {
  const handlers = new Map();
  return {
    bridge: {
      on() {},
      removeListener() {},
      handle(channel, handler) {
        if (handlers.has(channel)) throw new Error(`duplicate handler: ${channel}`);
        handlers.set(channel, handler);
      },
      removeHandler(channel) {
        handlers.delete(channel);
      },
      getWebContents: () => [],
    },
    count: () => handlers.size,
  };
}

function formatManifestErrors(errors) {
  return errors.map((issue) => `${issue.path}: ${issue.message}`).join("\n");
}

function compareVersions(left, right) {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
  }
  return 0;
}

export async function validateCompatibility({ manifest, source, tweakEntry, host }) {
  const validation = host.validateTweakManifest(manifest);
  if (!validation.ok) throw new Error(formatManifestErrors(validation.errors));
  if (manifest.minRuntime && compareVersions(host.runtimeVersion, manifest.minRuntime) < 0) {
    throw new Error(`GPT Context Window requires Claude++ ${manifest.minRuntime}, got ${host.runtimeVersion}`);
  }

  const renderer = rendererFixture(manifest);
  const rendererTweak = host.evaluateRendererTweak(source, tweakEntry, renderer.api);
  await rendererTweak.start(renderer.api);
  assert.equal(renderer.page?.id, "gpt-context-window", "Renderer must register its settings page");
  await rendererTweak.stop?.();
  assert.equal(renderer.unregisters, 1, "Renderer must unregister its settings page");

  const userRoot = mkdtempSync(join(tmpdir(), "gpt-context-window-compatibility-"));
  try {
    const tweak = host.loadMainTweak(tweakEntry);
    const ipc = mainIpcBridge();
    const startupEnvironment = host.createStartupEnvironmentService({
      userRoot,
      env: {},
      log: silentLog(),
    });
    const options = {
      manifest,
      userRoot,
      log: silentLog(),
      ipc: ipc.bridge,
      startupEnvironment,
    };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const lease = host.createMainTweakApiLease(options);
      const retained = lease.api.startupEnvironment;
      assert.ok(retained, "Main lease must expose startup environment");
      await tweak.start(lease.api);
      assert.equal(ipc.count(), 3, "Main lease must own three namespaced handlers");
      await tweak.stop?.();
      await lease.dispose();
      assert.equal(ipc.count(), 0, "Disposed Main lease must remove every handler");
      assert.throws(() => retained.getStatus(), /disposed/, "Disposed startup API must reject retained references");
    }
  } finally {
    rmSync(userRoot, { recursive: true, force: true });
  }

  return { runtimeVersion: host.runtimeVersion, tweakVersion: manifest.version };
}

async function loadClaudeHost(claudeRoot) {
  const sdk = await import(pathToFileURL(resolve(claudeRoot, "packages/sdk/src/index.ts")));
  const rendererHost = await import(
    pathToFileURL(resolve(claudeRoot, "packages/runtime/src/preload/tweak-host.ts"))
  );
  const tweakApi = await import(
    pathToFileURL(resolve(claudeRoot, "packages/runtime/src/tweak-api.ts"))
  );
  const startupEnvironment = await import(
    pathToFileURL(resolve(claudeRoot, "packages/runtime/src/startup-environment.ts"))
  );
  const runtimePackage = JSON.parse(readFileSync(resolve(claudeRoot, "package.json"), "utf8"));
  return {
    runtimeVersion: runtimePackage.version,
    validateTweakManifest: sdk.validateTweakManifest,
    evaluateRendererTweak: rendererHost.evaluateRendererTweak,
    createMainTweakApiLease: tweakApi.createMainTweakApiLease,
    createStartupEnvironmentService: startupEnvironment.initializeStartupEnvironment,
    loadMainTweak: (entry) => createRequire(import.meta.url)(entry),
  };
}

export async function runCompatibility(claudeRoot, tweakRoot) {
  const tweakEntry = resolve(tweakRoot, "index.js");
  const manifest = JSON.parse(readFileSync(resolve(tweakRoot, "manifest.json"), "utf8"));
  const source = readFileSync(tweakEntry, "utf8");
  return validateCompatibility({
    manifest,
    source,
    tweakEntry,
    host: await loadClaudeHost(claudeRoot),
  });
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  try {
    const claudeRoot = process.argv[2];
    const tweakRoot = process.argv[3];
    if (!claudeRoot || !tweakRoot) {
      throw new Error("usage: validate-claudeplusplus.mjs <claude-plusplus-root> <tweak-root>");
    }
    const result = await runCompatibility(claudeRoot, tweakRoot);
    console.log(
      `claudeplusplus-compatibility=passed runtime=${result.runtimeVersion} tweak=${result.tweakVersion}`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
