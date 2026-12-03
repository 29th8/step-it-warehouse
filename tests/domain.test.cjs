/* eslint-disable @typescript-eslint/no-require-imports */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function loadTypeScript(relativePath) {
  const filename = path.resolve(__dirname, "..", relativePath);
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  const loadedModule = new Module(filename, require.main);
  loadedModule.filename = filename;
  loadedModule.paths = Module._nodeModulePaths(path.dirname(filename));
  loadedModule._compile(compiled.outputText, filename);
  return loadedModule.exports;
}

const { isSessionCurrent, sessionDeadline, SESSION_IDLE_MS, SESSION_ABSOLUTE_MS } = loadTypeScript("lib/session-policy.ts");
const { checkRackOverlap } = loadTypeScript("lib/rack-utils.ts");

test("phiên hết hạn sau 2 giờ không hoạt động", () => {
  const start = 1_700_000_000_000;
  const token = { loginAt: start, activeAt: start };
  assert.equal(isSessionCurrent(token, start + SESSION_IDLE_MS - 1), true);
  assert.equal(isSessionCurrent(token, start + SESSION_IDLE_MS), false);
});

test("phiên hết hạn tuyệt đối sau 12 giờ dù có hoạt động", () => {
  const start = 1_700_000_000_000;
  const token = { loginAt: start, activeAt: start + SESSION_ABSOLUTE_MS - 1 };
  assert.equal(sessionDeadline(token, start + SESSION_ABSOLUTE_MS - 1), start + SESSION_ABSOLUTE_MS);
  assert.equal(isSessionCurrent(token, start + SESSION_ABSOLUTE_MS), false);
});

test("phiên thiếu hoặc có mốc thời gian không hợp lệ bị từ chối", () => {
  const now = 1_700_000_000_000;
  assert.equal(isSessionCurrent({}, now), false);
  assert.equal(isSessionCurrent({ loginAt: now + 1, activeAt: now + 1 }, now), false);
  assert.equal(isSessionCurrent({ loginAt: now - 1, activeAt: now - 2 }, now), false);
});

test("phát hiện vùng U trùng và cho phép vị trí liền kề", () => {
  const devices = [{ id: "a", rackUnit: 4, uHeight: 2 }];
  assert.equal(checkRackOverlap(5, 2, devices), true);
  assert.equal(checkRackOverlap(6, 2, devices), false);
  assert.equal(checkRackOverlap(4, 2, devices, "a"), false);
});
