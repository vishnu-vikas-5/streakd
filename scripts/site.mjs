// Gives the download page its own plain JavaScript copy of the night scene.
import { readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const source = readFileSync("src/night.ts", "utf8");
writeFileSync("site/night.js", "// Generated from src/night.ts by `npm run site`.\n" + stripTypeScriptTypes(source));
