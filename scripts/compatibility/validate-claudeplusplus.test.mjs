import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { validateCompatibility } from "./validate-claudeplusplus.mjs";

const scriptRoot = dirname(fileURLToPath(import.meta.url));
const tweakRoot = resolve(scriptRoot, "../..");
const manifest = JSON.parse(readFileSync(resolve(tweakRoot, "manifest.json"), "utf8"));
const source = readFileSync(resolve(tweakRoot, "index.js"), "utf8");

test("validates Renderer settings and revocable Main startup environment through Claude++", async () => {
  const result = await validateCompatibility({
    manifest,
    source,
    tweakEntry: resolve(tweakRoot, "index.js"),
    host: hostAdapter(),
  });

  assert.deepEqual(result, { runtimeVersion: "0.2.4", tweakVersion: "0.1.0" });
});

test("rejects a manifest refused by the Claude++ SDK", async () => {
  await assert.rejects(
    () => validateCompatibility({
      manifest,
      source,
      tweakEntry: resolve(tweakRoot, "index.js"),
      host: hostAdapter({
        validateTweakManifest: () => ({
          ok: false,
          errors: [{ path: "startupEnvironment.keys", message: "invalid" }],
          warnings: [],
        }),
      }),
    }),
    /startupEnvironment\.keys: invalid/,
  );
});

test("rejects a Claude++ runtime below the manifest minimum", async () => {
  await assert.rejects(
    () => validateCompatibility({
      manifest,
      source,
      tweakEntry: resolve(tweakRoot, "index.js"),
      host: hostAdapter({ runtimeVersion: "0.2.3" }),
    }),
    /requires Claude\+\+ 0\.2\.4/i,
  );
});

function hostAdapter(overrides = {}) {
  return {
    runtimeVersion: "0.2.4",
    validateTweakManifest: () => ({ ok: true, errors: [], warnings: [] }),
    evaluateRendererTweak(value, filename) {
      const module = { exports: {} };
      const factory = new Function(
        "module",
        "exports",
        "console",
        "require",
        `${value}\n//# sourceURL=${filename}`,
      );
      factory(module, module.exports, console, undefined);
      return module.exports;
    },
    createStartupEnvironmentService() {
      return {
        createApiLease() {
          let disposed = false;
          const guard = () => {
            if (disposed) throw new Error("startup environment API is disposed");
          };
          return {
            api: {
              getStatus() {
                guard();
                return { saved: null, applied: null, restartRequired: false };
              },
              save(config) {
                guard();
                return { saved: config, applied: null, restartRequired: true };
              },
              relaunch() {
                guard();
              },
            },
            dispose() {
              disposed = true;
            },
          };
        },
      };
    },
    createMainTweakApiLease(options) {
      const channels = new Set();
      const startup = options.startupEnvironment.createApiLease(options.manifest);
      return {
        api: {
          manifest: options.manifest,
          process: "main",
          storage: { get: (_key, fallback) => fallback, set() {}, delete() {}, all: () => ({}) },
          log: options.log,
          fs: {
            dataDir: "<test>",
            read: async () => "",
            write: async () => {},
            exists: async () => false,
          },
          ipc: {
            on: () => () => {},
            send() {},
            invoke: async () => { throw new Error("main cannot invoke renderer"); },
            handle(channel, handler) {
              const namespaced = `claudepp:${options.manifest.id}:${channel}`;
              options.ipc.handle(namespaced, handler);
              channels.add(namespaced);
            },
          },
          startupEnvironment: startup.api,
        },
        async dispose() {
          startup.dispose();
          for (const channel of channels) options.ipc.removeHandler(channel);
          channels.clear();
        },
      };
    },
    loadMainTweak: (entry) => createRequire(import.meta.url)(entry),
    ...overrides,
  };
}
