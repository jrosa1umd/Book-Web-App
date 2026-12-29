// Applies changes.txt before a build, if there is one, then removes it. Each file lists line edits from the
// bottom up (the format of "diff -e") and the fingerprint the result must have, or nothing is changed.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

if (existsSync("changes.txt")) {
  const done = [];
  for (const part of readFileSync("changes.txt", "utf8").split(/^=== /m).slice(1)) {
    const [head, ...script] = part.split("\n"), [path, want] = head.split(" ");
    if (!/^(app|components|lib|tests)\/[\w.-]+$/.test(path)) throw new Error(`Unexpected file: ${path}`);
    const lines = readFileSync(path, "utf8").split("\n");
    for (let i = 0; i < script.length; i++) {
      const m = /^(\d+)(?:,(\d+))?([acd])$/.exec(script[i]);
      if (!m) { if (script[i]) throw new Error(`${path}: can't read "${script[i]}"`); continue; }
      const from = Number(m[1]), to = Number(m[2] ?? m[1]), added = [];
      if (m[3] !== "d") for (i++; script[i] !== "."; i++) {
        if (i >= script.length) throw new Error(`${path}: an edit has no end`);
        added.push(script[i]);
      }
      if (m[3] === "a") lines.splice(from, 0, ...added);
      else lines.splice(from - 1, to - from + 1, ...added);
    }
    const text = lines.join("\n"), got = createHash("sha256").update(text).digest("hex").slice(0, 16);
    if (got !== want) throw new Error(`${path}: fingerprint is ${got}, expected ${want}`);
    done.push([path, text]);
  }
  for (const [path, text] of done) writeFileSync(path, text);
  rmSync("changes.txt");
  execFileSync("git", ["add", "changes.txt", ...done.map(([path]) => path)]);
  console.log(`Updated ${done.length} files`);
}
