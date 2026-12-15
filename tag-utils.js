/**
 * Hierarchical tag helpers shared by desktop (CommonJS).
 * Paths use `/` for hierarchy: "工作/开会". Flat tags are single segments.
 */

const TAG_SEGMENT_RE = /^[^\s#/]{1,40}$/u;
/** Hashtag in free text: #工作 or #工作/开会 */
const HASHTAG_RE = /(^|[\s，,、；;])#([^\s#]+)/gu;

function normalizeTagSegment(raw) {
  const s = String(raw || "")
    .trim()
    .replace(/^#+/, "")
    .replace(/\/+/g, "");
  if (!s || /\s/.test(s) || s.includes("#")) return "";
  if (s.length > 40) return s.slice(0, 40);
  return TAG_SEGMENT_RE.test(s) ? s : s.replace(/[\s#/]+/g, "");
}

function normalizeTagPath(raw) {
  const text = String(raw || "")
    .trim()
    .replace(/^#+/, "")
    .replace(/\\/g, "/");
  if (!text) return "";
  const parts = text
    .split("/")
    .map((p) => normalizeTagSegment(p))
    .filter(Boolean);
  if (!parts.length) return "";
  return parts.join("/");
}

function normalizeTagList(raw) {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? (() => {
          try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return String(raw)
              .split(/[,，]/)
              .map((s) => s.trim())
              .filter(Boolean);
          }
        })()
      : [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const path = normalizeTagPath(item);
    if (!path || seen.has(path)) continue;
    seen.add(path);
    out.push(path);
  }
  return out.slice(0, 40);
}

/**
 * Extract #tags from note text. Tags are removed from the returned note.
 * @returns {{ note: string, tags: string[] }}
 */
function extractTagsFromNote(noteText, existingTags) {
  const existing = normalizeTagList(existingTags);
  const found = [];
  const seen = new Set(existing);
  for (const t of existing) seen.add(t);

  let text = String(noteText || "");
  text = text.replace(HASHTAG_RE, (full, lead, body) => {
    const path = normalizeTagPath(body);
    if (!path) return full;
    if (!seen.has(path)) {
      seen.add(path);
      found.push(path);
    }
    return lead || "";
  });

  const note = text.replace(/[ \t]{2,}/g, " ").replace(/\s+$/gm, "").trim();
  return {
    note,
    tags: normalizeTagList([...existing, ...found]),
  };
}

/** Ancestor paths including self: "a/b/c" → ["a","a/b","a/b/c"] */
function expandTagAncestors(path) {
  const norm = normalizeTagPath(path);
  if (!norm) return [];
  const parts = norm.split("/");
  const out = [];
  for (let i = 0; i < parts.length; i += 1) {
    out.push(parts.slice(0, i + 1).join("/"));
  }
  return out;
}

function ensureCatalogPaths(catalogNodes, paths) {
  const nodes = Array.isArray(catalogNodes) ? catalogNodes.map(cloneNode) : [];
  const byPath = new Map();
  rebuildPathIndex(nodes, byPath);

  for (const raw of normalizeTagList(paths)) {
    for (const path of expandTagAncestors(raw)) {
      if (byPath.has(path)) continue;
      const parts = path.split("/");
      const name = parts[parts.length - 1];
      const parentPath = parts.length > 1 ? parts.slice(0, -1).join("/") : "";
      const parent = parentPath ? byPath.get(parentPath) : null;
      const node = {
        id: newTagId(),
        name,
        parentId: parent ? parent.id : null,
      };
      nodes.push(node);
      byPath.set(path, node);
    }
  }
  return nodes;
}

function cloneNode(n) {
  return {
    id: String(n.id || newTagId()),
    name: normalizeTagSegment(n.name) || String(n.name || "").trim().slice(0, 40),
    parentId: n.parentId == null || n.parentId === "" ? null : String(n.parentId),
  };
}

function newTagId() {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function rebuildPathIndex(nodes, map) {
  map.clear();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  function pathOf(node, guard) {
    if (!node || guard.has(node.id)) return "";
    guard.add(node.id);
    const name = normalizeTagSegment(node.name) || node.name;
    if (!node.parentId) return name;
    const parent = byId.get(node.parentId);
    if (!parent) return name;
    const parentPath = pathOf(parent, guard);
    return parentPath ? `${parentPath}/${name}` : name;
  }
  for (const node of nodes) {
    const p = pathOf(node, new Set());
    if (p) map.set(p, node);
  }
  return map;
}

function catalogPaths(nodes) {
  const map = new Map();
  rebuildPathIndex(Array.isArray(nodes) ? nodes : [], map);
  return [...map.keys()].sort((a, b) => a.localeCompare(b, "zh"));
}

function normalizeCatalog(raw) {
  if (!Array.isArray(raw)) return [];
  const nodes = [];
  const ids = new Set();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const name = normalizeTagSegment(item.name);
    if (!name) continue;
    let id = String(item.id || "").trim() || newTagId();
    if (ids.has(id)) id = newTagId();
    ids.add(id);
    nodes.push({
      id,
      name,
      parentId:
        item.parentId == null || item.parentId === ""
          ? null
          : String(item.parentId),
    });
  }
  // Drop parentIds that don't exist
  const idSet = new Set(nodes.map((n) => n.id));
  for (const n of nodes) {
    if (n.parentId && !idSet.has(n.parentId)) n.parentId = null;
  }
  // Break cycles
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    const seen = new Set();
    let cur = n;
    while (cur && cur.parentId) {
      if (seen.has(cur.id)) {
        n.parentId = null;
        break;
      }
      seen.add(cur.id);
      cur = byId.get(cur.parentId);
    }
  }
  return nodes;
}

/**
 * Compute path rewrite map when catalog changes (old path → new path).
 * @param {object[]} beforeNodes
 * @param {object[]} afterNodes
 */
function catalogPathRewrites(beforeNodes, afterNodes) {
  const before = new Map();
  const after = new Map();
  rebuildPathIndex(normalizeCatalog(beforeNodes), before);
  rebuildPathIndex(normalizeCatalog(afterNodes), after);

  const beforeById = new Map();
  for (const [path, node] of before) beforeById.set(node.id, path);
  const afterById = new Map();
  for (const [path, node] of after) afterById.set(node.id, path);

  const rewrites = [];
  for (const [id, oldPath] of beforeById) {
    const newPath = afterById.get(id);
    if (newPath && newPath !== oldPath) {
      rewrites.push({ from: oldPath, to: newPath });
    }
  }
  // Longer paths first so nested rewrites apply correctly
  rewrites.sort((a, b) => b.from.length - a.from.length);
  return rewrites;
}

function rewriteTagPath(tag, rewrites) {
  let next = normalizeTagPath(tag);
  if (!next) return "";
  for (const { from, to } of rewrites) {
    if (next === from) return to;
    if (next.startsWith(`${from}/`)) {
      next = `${to}${next.slice(from.length)}`;
      break;
    }
  }
  return next;
}

function rewriteTagList(tags, rewrites) {
  if (!rewrites.length) return normalizeTagList(tags);
  return normalizeTagList(
    normalizeTagList(tags).map((t) => rewriteTagPath(t, rewrites))
  );
}

/** Filter suggestions for autocomplete after typing `#query` */
function suggestTags(catalogOrPaths, query, limit = 8) {
  const q = String(query || "")
    .replace(/^#+/, "")
    .toLowerCase();
  const paths = Array.isArray(catalogOrPaths)
    ? catalogOrPaths[0] && typeof catalogOrPaths[0] === "object"
      ? catalogPaths(catalogOrPaths)
      : catalogOrPaths.map(normalizeTagPath).filter(Boolean)
    : [];
  const scored = [];
  for (const path of paths) {
    const lower = path.toLowerCase();
    if (!q) {
      scored.push({ path, score: 0 });
      continue;
    }
    if (lower === q) scored.push({ path, score: 100 });
    else if (lower.startsWith(q)) scored.push({ path, score: 80 });
    else if (lower.includes(`/${q}`)) scored.push({ path, score: 60 });
    else if (lower.includes(q)) scored.push({ path, score: 40 });
  }
  scored.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path, "zh"));
  return scored.slice(0, limit).map((s) => s.path);
}

module.exports = {
  normalizeTagSegment,
  normalizeTagPath,
  normalizeTagList,
  extractTagsFromNote,
  expandTagAncestors,
  ensureCatalogPaths,
  normalizeCatalog,
  catalogPaths,
  catalogPathRewrites,
  rewriteTagList,
  rewriteTagPath,
  suggestTags,
  newTagId,
};
