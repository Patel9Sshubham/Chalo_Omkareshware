// Restore a backup made by backup.mjs into the database named by MONGO_URI.
//
//   npm run restore -- <backup folder>                  (dry run: shows what would be restored)
//   npm run restore -- <backup folder> --confirm        (actually writes)
//   npm run restore -- <backup folder> --confirm --drop (empties each collection first)
//
// Typical use: create the client's new production cluster, put ITS connection string in
// MONGO_URI, then restore the backup into it.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import readline from "node:readline";
import mongoose from "mongoose";
// Use the BSON build that ships with the MongoDB driver so ObjectId/Date/Binary types always match.
const { EJSON } = mongoose.mongo.BSON;
import { connectDB, resolveMongoUri } from "../src/config/db.js";

const args = process.argv.slice(2);
const folder = args.find((arg) => !arg.startsWith("--"));
const confirm = args.includes("--confirm");
const drop = args.includes("--drop");

if (!folder || !fs.existsSync(path.join(folder, "manifest.json"))) {
  console.error("Usage: npm run restore -- <backup folder> [--confirm] [--drop]");
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(path.join(folder, "manifest.json"), "utf8"));
await connectDB(resolveMongoUri());
const db = mongoose.connection.db;
console.log(`Backup from ${manifest.createdAt} (database "${manifest.database}")`);
console.log(`Target database: "${db.databaseName}" ${confirm ? "" : "(dry run, nothing will be written)"}\n`);

for (const [name, info] of Object.entries(manifest.collections)) {
  console.log(`${name.padEnd(20)} ${String(info.documents).padStart(6)} documents`);
  if (!confirm) continue;

  const collection = db.collection(name);
  if (drop) await collection.deleteMany({});

  const rl = readline.createInterface({ input: fs.createReadStream(path.join(folder, `${name}.jsonl.gz`)).pipe(zlib.createGunzip()) });
  let batch = [];
  let restored = 0;
  const flush = async () => {
    if (!batch.length) return;
    // Upsert by _id so running a restore twice never creates duplicates.
    await collection.bulkWrite(batch.map((doc) => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })));
    restored += batch.length;
    batch = [];
  };
  for await (const line of rl) {
    if (!line.trim()) continue;
    batch.push(EJSON.parse(line, { relaxed: false }));
    if (batch.length >= 200) await flush();
  }
  await flush();
  console.log(`  restored ${restored}`);
}

await mongoose.disconnect();
console.log(confirm ? "\nRestore complete." : "\nDry run only. Add --confirm to restore.");

