// Gives the download page its own plain JavaScript copy of the app's animated backgrounds.
import { readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
for (const name of ["night", "backdrops"]) {
  const source = stripTypeScriptTypes(readFileSync(`src/${name}.ts`, "utf8"));
  writeFileSync(`site/${name}.js`, `// Generated from src/${name}.ts by \`npm run site\`.\n${source}`);
}
