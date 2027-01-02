// Writes latest.json, which installed apps read to find out about a new version,
// and notes.md for the release page. Both come from CHANGELOG.md.
// Usage: node scripts/update-manifest.mjs <folder with the release files>
import { readFileSync, writeFileSync } from "node:fs";

const dir = process.argv[2];
const repo = "https://github.com/vishnu-vikas-5/streakd/releases/download";
const { version, plugins } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
if (plugins.updater.pubkey === "SET_AT_FIRST_RELEASE") throw new Error("Set the update key in src-tauri/tauri.conf.json first");
const tag = process.env.GITHUB_REF_NAME;
if (tag && tag !== `v${version}`) throw new Error(`The tag is ${tag} but the app says ${version}`);

const section = readFileSync("CHANGELOG.md", "utf8").split(/^## /m).find((s) => s.startsWith(`${version}\n`));
if (!section) throw new Error(`CHANGELOG.md has nothing about ${version}`);
const notes = section.slice(version.length).trim();

const file = (name) => ({ signature: readFileSync(`${dir}/${name}.sig`, "utf8").trim(), url: `${repo}/v${version}/${name}` });
const mac = file("Streakd-mac-update.tar.gz");
writeFileSync(`${dir}/latest.json`, JSON.stringify({
  version, notes, pub_date: new Date().toISOString(),
  platforms: { "darwin-aarch64": mac, "darwin-x86_64": mac, "windows-x86_64": file("Streakd-windows-setup.exe") },
}, null, 2));
writeFileSync("notes.md", `${notes}\n`);
