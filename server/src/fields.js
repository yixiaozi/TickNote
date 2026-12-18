/**
 * Extensible session fields.
 *
 * Stored as one JSON object so the website can add keys later.
 * Clients that do not send `fields` leave the stored object untouched.
 * Clients that send `fields` merge key by key: unknown keys stay,
 * null deletes one key, and omitted keys are not cleared.
 * That keeps an older Twigmark or TickNote from wiping data it does not know.
 */

const FIELD_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,31}$/;
const MAX_KEYS = 32;
const MAX_STRING = 500;
const MAX_JSON = 8000;

function blank() {
  return { present: false, fields: {} };
}

function normalizeFieldsObject(value) {
  if (value == null) return blank();
  let source = value;
  if (typeof source === "string") {
    const text = source.trim();
    if (!text) return blank();
    try {
      source = JSON.parse(text);
    } catch {
      return blank();
    }
  }
  if (!source || typeof source !== "object" || Array.isArray(source)) return blank();

  const fields = {};
  const keys = Object.keys(source);
  for (let i = 0; i < keys.length && Object.keys(fields).length < MAX_KEYS; i += 1) {
    const key = keys[i];
    if (!FIELD_KEY.test(key)) continue;
    const raw = source[key];
    if (raw == null) {
      fields[key] = null;
      continue;
    }
    if (typeof raw === "boolean") {
      fields[key] = raw;
      continue;
    }
    if (typeof raw === "number" && Number.isFinite(raw)) {
      fields[key] = raw;
      continue;
    }
    if (typeof raw === "string") {
      fields[key] = raw.replace(/\u0000/g, "").slice(0, MAX_STRING);
    }
  }
  return { present: true, fields };
}

function extractFields(raw) {
  if (!raw || typeof raw !== "object") return blank();
  if (Object.prototype.hasOwnProperty.call(raw, "fields")) {
    return normalizeFieldsObject(raw.fields);
  }
  if (Object.prototype.hasOwnProperty.call(raw, "fields_json")) {
    return normalizeFieldsObject(raw.fields_json);
  }
  return blank();
}

function parseStoredFields(json) {
  try {
    const parsed = JSON.parse(json || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const fields = normalizeFieldsObject(parsed).fields;
    Object.keys(fields).forEach((key) => {
      if (fields[key] == null) delete fields[key];
    });
    return fields;
  } catch {
    return {};
  }
}

function mergeFields(existingJson, incoming) {
  const base = parseStoredFields(existingJson);
  const patch = incoming && typeof incoming === "object" ? incoming : {};
  Object.keys(patch).forEach((key) => {
    if (!FIELD_KEY.test(key)) return;
    if (patch[key] == null) delete base[key];
    else base[key] = patch[key];
  });
  const keys = Object.keys(base).slice(0, MAX_KEYS);
  const limited = {};
  keys.forEach((key) => {
    limited[key] = base[key];
  });
  let encoded = JSON.stringify(limited);
  if (encoded.length <= MAX_JSON) return encoded;
  while (keys.length > 0 && encoded.length > MAX_JSON) {
    delete limited[keys.pop()];
    encoded = JSON.stringify(limited);
  }
  return encoded;
}

function fillMissingFields(existingJson, incoming) {
  const base = parseStoredFields(existingJson);
  const patch = incoming && typeof incoming === "object" ? incoming : {};
  Object.keys(patch).forEach((key) => {
    if (!FIELD_KEY.test(key)) return;
    if (patch[key] == null || patch[key] === "") return;
    if (!Object.prototype.hasOwnProperty.call(base, key)) base[key] = patch[key];
  });
  return JSON.stringify(base);
}

/**
 * Reads the block Twigmark used to stuff into details.
 * Returns null unless the whole text matches, so other timelines are left alone.
 */
function parseLegacyPomodoroDetails(details) {
  const text = String(details || "").replace(/\r\n/g, "\n").trim();
  const match = text.match(
    /^来源:\s*番茄钟\n文件:\s*([^\n]*)\n节点:\s*([^/\n]+)\/([^\n]+?)(?:\n暂停:\s*([^\n]*))?(?:\n备注:\s*([\s\S]*))?$/
  );
  if (!match) return null;
  const fields = {
    source: "pomodoro",
    rootId: match[2].trim(),
    nodeId: match[3].trim(),
  };
  const file = match[1].trim();
  if (file) fields.file = file;
  const pauses = match[4] != null ? match[4].trim() : "";
  if (pauses) fields.pauses = pauses;
  const note = match[5] != null ? match[5].trim() : "";
  return { fields, note };
}

module.exports = {
  extractFields,
  parseStoredFields,
  mergeFields,
  fillMissingFields,
  parseLegacyPomodoroDetails,
};
