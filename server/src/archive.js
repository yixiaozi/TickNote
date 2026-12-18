const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { db, DB_PATH, DATA_DIR } = require("./db");

const ARCHIVES_DIR = path.join(DATA_DIR, "archives");
const ATTACHMENTS_DIR = path.join(DATA_DIR, "attachments");

function stampId(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, "-");
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function copyDir(from, to) {
  if (!fs.existsSync(from)) return { files: 0, bytes: 0 };
  fs.mkdirSync(to, { recursive: true });
  let files = 0;
  let bytes = 0;
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) {
      const nested = copyDir(src, dest);
      files += nested.files;
      bytes += nested.bytes;
    } else if (entry.isFile()) {
      fs.copyFileSync(src, dest);
      files += 1;
      bytes += fs.statSync(dest).size;
    }
  }
  return { files, bytes };
}

function readBackupStats(filePath) {
  const Database = require("better-sqlite3");
  const backup = new Database(filePath, { readonly: true, fileMustExist: true });
  try {
    const integrity = backup.pragma("integrity_check", { simple: true });
    const sessions = backup.prepare("SELECT COUNT(*) AS n FROM sessions").get().n;
    const live = backup
      .prepare("SELECT COUNT(*) AS n FROM sessions WHERE deleted = 0")
      .get().n;
    const users = backup.prepare("SELECT COUNT(*) AS n FROM users").get().n;
    return {
      integrity: String(integrity),
      sessions: Number(sessions) || 0,
      liveSessions: Number(live) || 0,
      deletedSessions: Math.max(0, Number(sessions) - Number(live)),
      users: Number(users) || 0,
    };
  } finally {
    backup.close();
  }
}

function createArchive() {
  fs.mkdirSync(ARCHIVES_DIR, { recursive: true });
  const id = stampId();
  const dir = path.join(ARCHIVES_DIR, id);
  fs.mkdirSync(dir, { recursive: false });
  const dest = path.join(dir, "timeline.sqlite");
  return db.backup(dest).then(() => {
    const stats = readBackupStats(dest);
    if (stats.integrity !== "ok") {
      fs.rmSync(dir, { recursive: true, force: true });
      throw new Error("archive_integrity_failed");
    }
    const attachments = copyDir(ATTACHMENTS_DIR, path.join(dir, "attachments"));
    const sqliteBytes = fs.statSync(dest).size;
    const manifest = {
      id,
      createdAt: new Date().toISOString(),
      sessions: stats.sessions,
      liveSessions: stats.liveSessions,
      deletedSessions: stats.deletedSessions,
      users: stats.users,
      integrity: stats.integrity,
      sqliteBytes,
      sqliteSha256: sha256File(dest),
      attachmentFiles: attachments.files,
      attachmentBytes: attachments.bytes,
      sourceDatabase: path.basename(DB_PATH),
      readOnlySnapshot: true,
    };
    fs.writeFileSync(
      path.join(dir, "manifest.json"),
      JSON.stringify(manifest, null, 2)
    );
    return manifest;
  }).catch((err) => {
    fs.rmSync(dir, { recursive: true, force: true });
    throw err;
  });
}

function listArchives() {
  if (!fs.existsSync(ARCHIVES_DIR)) return [];
  const items = [];
  for (const name of fs.readdirSync(ARCHIVES_DIR)) {
    const manifestPath = path.join(ARCHIVES_DIR, name, "manifest.json");
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      items.push({
        id: manifest.id || name,
        createdAt: manifest.createdAt || null,
        sessions: manifest.sessions || 0,
        liveSessions: manifest.liveSessions || 0,
        users: manifest.users || 0,
        sqliteBytes: manifest.sqliteBytes || 0,
        attachmentFiles: manifest.attachmentFiles || 0,
        integrity: manifest.integrity || "",
      });
    } catch {
      /* skip a damaged manifest; leave the folder in place */
    }
  }
  items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return items;
}

module.exports = { createArchive, listArchives, ARCHIVES_DIR };
