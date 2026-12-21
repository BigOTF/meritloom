import { copyFileSync, existsSync, readdirSync } from "node:fs";
import { join, sep } from "node:path";

// Next 16 on Windows can emit nested segment paths instead of dotted URLs.
for (const file of readdirSync("out", { recursive: true })) {
  const parts = file.split(sep);
  if (parts.at(-1) !== "__PAGE__.txt") continue;
  const start = parts.findIndex((part) => part.startsWith("__next."));
  if (start < 0) continue;
  const target = join("out", ...parts.slice(0, start), parts.slice(start).join("."));
  if (!existsSync(target)) copyFileSync(join("out", file), target);
}
