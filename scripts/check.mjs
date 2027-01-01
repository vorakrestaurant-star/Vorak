import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const html = readFileSync("index.html", "utf8");
const manifest = JSON.parse(readFileSync("manifest.webmanifest", "utf8"));
const worker = readFileSync("sw.js", "utf8");

const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (inlineScripts.length !== 1) throw new Error("Expected exactly one application script block.");
const temp = join(tmpdir(), "vorak-inline-check.mjs");
writeFileSync(temp, inlineScripts[0][1]);
const syntax = spawnSync(process.execPath, ["--check", temp], { encoding: "utf8" });
unlinkSync(temp);
if (syntax.status !== 0) throw new Error(syntax.stderr || "JavaScript syntax check failed.");

for (const required of ["cloudAuthScreen", "auth.signUp", "auth.signInWithPassword", "bootstrap-director", "VORAK_LOCAL_DB", "syncQueue", "getSyncDeviceId", "queueSyncChange", "restaurant_sync_events", "pushSyncQueue", "pullSyncEvents", "startCloudSync", "makeSyncUuid", "vorak-sync-applied", "subscribe(status", "const DB_VERSION = 3"]) {
  if (!html.includes(required)) throw new Error("Missing required application feature: " + required);
}
if (/service_role|SUPABASE_SERVICE_ROLE_KEY/i.test(html)) throw new Error("A privileged server key must never be shipped to the browser.");
if (!manifest.icons?.some(icon => icon.sizes === "192x192") || !manifest.icons?.some(icon => icon.sizes === "512x512")) {
  throw new Error("PWA icons are missing.");
}
if (!/const CACHE_NAME = 'vorak-shell-v080'/.test(worker)) throw new Error("Service worker cache version was not advanced.");
console.log("VORAK quality checks passed: JavaScript syntax, manifest, PWA cache, auth flow, offline queue, cloud sync and client-key safety.");
