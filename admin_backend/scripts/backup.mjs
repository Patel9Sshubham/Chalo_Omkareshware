// Full database backup: every collection is written to its own .jsonl file (one document per line,
// MongoDB Extended JSON so ObjectIds, dates and uploaded images round-trip exactly).
//
//   cd admin_backend
//   npm run backup                       -> ./backups/<timestamp>/
//   npm run backup -- --out D:\backups   -> D:\backups\<timestamp>/
//   npm run backup -- --keep 14          -> also delete backups older than the newest 14
//
// Restore with `npm run restore -- <backup folder> --confirm`.
// Run it daily from a scheduler (Coolify "Scheduled Task", cron, or Windows Task Scheduler).
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import mongoose from "mongoose";
// Use the BSON build that ships with the MongoDB driver so ObjectId/Date/Binary types always match.
const { EJSON } = mongoose.mongo.BSON;
import { connectDB, resolveMongoUri } from "../src/config/db.js";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const outRoot = path.resolve(flag("--out") || "./backups");
const keep = Number(flag("--keep") || 0);
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dir = path.join(outRoot, stamp);

await connectDB(resolveMongoUri());
const db = mongoose.connection.db;
fs.mkdirSync(dir, { recursive: true });

const manifest = { createdAt: new Date().toISOString(), database: db.databaseName, collections: {} };

for (const info of await db.listCollections({}, { nameOnly: true }).toArray()) {
  if (info.name.startsWith("system.")) continue;

  const file = path.join(dir, `${info.name}.jsonl.gz`);
  const cursor = db.collection(info.name).find({});
  let count = 0;

  async function* lines() {
    for await (const doc of cursor) {
      count += 1;
      yield EJSON.stringify(doc, { relaxed: false }) + "\n";
    }
  }

  await pipeline(Readable.from(lines()), zlib.createGzip(), fs.createWriteStream(file));
  manifest.collections[info.name] = { documents: count, bytes: fs.statSync(file).size };
  console.log(`${info.name.padEnd(20)} ${String(count).padStart(6)} documents`);
}

fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
await mongoose.disconnect();

if (keep > 0) {
  const old = fs
    .readdirSync(outRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}T/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse()
    .slice(keep);
  for (const name of old) {
    fs.rmSync(path.join(outRoot, name), { recursive: true, force: true });
    console.log(`removed old backup ${name}`);
  }
}

const total = Object.values(manifest.collections).reduce((sum, item) => sum + item.documents, 0);
console.log(`\nBackup complete: ${total} documents in ${Object.keys(manifest.collections).length} collections -> ${dir}`);

