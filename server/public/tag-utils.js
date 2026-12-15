/**
 * Hierarchical tag helpers for the website (browser).
 * Keep in sync with ../../tag-utils.js
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.TickNoteTags = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TAG_SEGMENT_RE = /^[^\s#/]{1,40}$/u;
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
        ? (function () {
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

  function extractTagsFromNote(noteText, existingTags) {
    const existing = normalizeTagList(existingTags);
    const found = [];
    const seen = new Set(existing);

    let text = String(noteText || "");
    text = text.replace(HASHTAG_RE, function (full, lead, body) {
      const path = normalizeTagPath(body);
      if (!path) return full;
      if (!seen.has(path)) {
        seen.add(path);
        found.push(path);
      }
      return lead || "";
    });

    const note = text
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\s+$/gm, "")
      .trim();
    return {
      note: note,
      tags: normalizeTagList(existing.concat(found)),
    };
  }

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

  function newTagId() {
    return (
      "t_" +
      Date.now().toString(36) +
      "_" +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function cloneNode(n) {
    return {
      id: String(n.id || newTagId()),
      name: normalizeTagSegment(n.name) || String(n.name || "").trim().slice(0, 40),
      parentId:
        n.parentId == null || n.parentId === "" ? null : String(n.parentId),
    };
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
      return parentPath ? parentPath + "/" + name : name;
    }
    for (const node of nodes) {
      const p = pathOf(node, new Set());
      if (p) map.set(p, node);
    }
    return map;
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
        id: id,
        name: name,
        parentId:
          item.parentId == null || item.parentId === ""
            ? null
            : String(item.parentId),
      });
    }
    const idSet = new Set(nodes.map((n) => n.id));
    for (const n of nodes) {
      if (n.parentId && !idSet.has(n.parentId)) n.parentId = null;
    }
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

  function catalogPaths(nodes) {
    const map = new Map();
    rebuildPathIndex(Array.isArray(nodes) ? nodes : [], map);
    return Array.from(map.keys()).sort(function (a, b) {
      return a.localeCompare(b, "zh");
    });
  }

  function ensureCatalogPaths(catalogNodes, paths) {
    const nodes = Array.isArray(catalogNodes)
      ? catalogNodes.map(cloneNode)
      : [];
    const byPath = new Map();
    rebuildPathIndex(nodes, byPath);

    for (const raw of normalizeTagList(paths)) {
      for (const path of expandTagAncestors(raw)) {
        if (byPath.has(path)) continue;
        const parts = path.split("/");
        const name = parts[parts.length - 1];
        const parentPath =
          parts.length > 1 ? parts.slice(0, -1).join("/") : "";
        const parent = parentPath ? byPath.get(parentPath) : null;
        const node = {
          id: newTagId(),
          name: name,
          parentId: parent ? parent.id : null,
        };
        nodes.push(node);
        byPath.set(path, node);
      }
    }
    return nodes;
  }

  function catalogPathRewrites(beforeNodes, afterNodes) {
    const before = new Map();
    const after = new Map();
    rebuildPathIndex(normalizeCatalog(beforeNodes), before);
    rebuildPathIndex(normalizeCatalog(afterNodes), after);

    const beforeById = new Map();
    before.forEach(function (node, path) {
      beforeById.set(node.id, path);
    });
    const afterById = new Map();
    after.forEach(function (node, path) {
      afterById.set(node.id, path);
    });

    const rewrites = [];
    beforeById.forEach(function (oldPath, id) {
      const newPath = afterById.get(id);
      if (newPath && newPath !== oldPath) {
        rewrites.push({ from: oldPath, to: newPath });
      }
    });
    rewrites.sort(function (a, b) {
      return b.from.length - a.from.length;
    });
    return rewrites;
  }

  function rewriteTagPath(tag, rewrites) {
    let next = normalizeTagPath(tag);
    if (!next) return "";
    for (let i = 0; i < rewrites.length; i += 1) {
      const from = rewrites[i].from;
      const to = rewrites[i].to;
      if (next === from) return to;
      if (next.indexOf(from + "/") === 0) {
        next = to + next.slice(from.length);
        break;
      }
    }
    return next;
  }

  function rewriteTagList(tags, rewrites) {
    if (!rewrites.length) return normalizeTagList(tags);
    return normalizeTagList(
      normalizeTagList(tags).map(function (t) {
        return rewriteTagPath(t, rewrites);
      })
    );
  }

  function suggestTags(catalogOrPaths, query, limit) {
    limit = limit || 8;
    const q = String(query || "")
      .replace(/^#+/, "")
      .toLowerCase();
    let paths;
    if (
      Array.isArray(catalogOrPaths) &&
      catalogOrPaths[0] &&
      typeof catalogOrPaths[0] === "object"
    ) {
      paths = catalogPaths(catalogOrPaths);
    } else if (Array.isArray(catalogOrPaths)) {
      paths = catalogOrPaths.map(normalizeTagPath).filter(Boolean);
    } else {
      paths = [];
    }
    const scored = [];
    for (let i = 0; i < paths.length; i += 1) {
      const path = paths[i];
      const lower = path.toLowerCase();
      if (!q) scored.push({ path: path, score: 0 });
      else if (lower === q) scored.push({ path: path, score: 100 });
      else if (lower.indexOf(q) === 0) scored.push({ path: path, score: 80 });
      else if (lower.indexOf("/" + q) >= 0)
        scored.push({ path: path, score: 60 });
      else if (lower.indexOf(q) >= 0) scored.push({ path: path, score: 40 });
    }
    scored.sort(function (a, b) {
      return b.score - a.score || a.path.localeCompare(b.path, "zh");
    });
    return scored.slice(0, limit).map(function (s) {
      return s.path;
    });
  }

  return {
    normalizeTagSegment: normalizeTagSegment,
    normalizeTagPath: normalizeTagPath,
    normalizeTagList: normalizeTagList,
    extractTagsFromNote: extractTagsFromNote,
    expandTagAncestors: expandTagAncestors,
    ensureCatalogPaths: ensureCatalogPaths,
    normalizeCatalog: normalizeCatalog,
    catalogPaths: catalogPaths,
    catalogPathRewrites: catalogPathRewrites,
    rewriteTagList: rewriteTagList,
    rewriteTagPath: rewriteTagPath,
    suggestTags: suggestTags,
    newTagId: newTagId,
  };
});
