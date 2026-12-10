const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

test("las copias embebidas en entrevistador.html coinciden con los módulos fuente", () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, "../../scripts/sincroniza.mjs"), "--comprueba"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});
