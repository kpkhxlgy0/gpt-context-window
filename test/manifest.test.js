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
