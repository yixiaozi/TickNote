import type { Session } from "./types";

export function newId(): string {
  return `m-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function formatDuration(totalMinutes: number): string {
  const minutes = Math.max(0, Number(totalMinutes) || 0);
  if (minutes < 60) {
    const rounded = Math.round(minutes * 10) / 10;
    return `${rounded} 分`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = Math.round((minutes % 60) * 10) / 10;
  if (hours < 24) {
    return rem > 0 ? `${hours} 小时 ${rem} 分` : `${hours} 小时`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days} 天 ${remHours} 小时` : `${days} 天`;
}

/** Recent foreign sessions that should force local timer restart (avoid overlap). */
export const REMOTE_TIMER_RESTART_WINDOW_MS = 15 * 60 * 1000;

export function findRecentForeignSessions(
  localSessions: Session[],
  remoteSessions: Session[],
  options: { myDevice?: string; windowMs?: number } = {}
): Session[] {
  const localIds = new Set(
    (localSessions || []).map((s) => s?.id).filter(Boolean) as string[]
  );
  const windowMs = Math.max(
    60_000,
    Number(options.windowMs) || REMOTE_TIMER_RESTART_WINDOW_MS
  );
  const cutoff = Date.now() - windowMs;
  const mine = String(options.myDevice || "").trim();
  return (remoteSessions || []).filter((remote) => {
    if (!remote?.id || remote.deleted) return false;
    if (localIds.has(remote.id)) return false;
    const device = String(remote.device || "").trim();
    if (mine && device && device === mine) return false;
    const stamp = new Date(
      remote.endedAt || remote.updatedAt || remote.startedAt || 0
    ).getTime();
    return Number.isFinite(stamp) && stamp >= cutoff;
  });
}

export function mergeSessions(
  localSessions: Session[],
  remoteSessions: Session[]
): Session[] {
  const map = new Map<string, Session>();
  for (const session of localSessions || []) {
    if (!session?.id) continue;
    map.set(session.id, {
      ...session,
      updatedAt:
        session.updatedAt || session.endedAt || session.startedAt || null,
    });
  }
  for (const remote of remoteSessions || []) {
    if (!remote?.id) continue;
    if (remote.deleted) {
      map.delete(remote.id);
      continue;
    }
    const local = map.get(remote.id);
    const remoteUpdated = remote.updatedAt || remote.endedAt || "";
    const localUpdated =
      (local && (local.updatedAt || local.endedAt || local.startedAt)) || "";
    if (!local || String(remoteUpdated) > String(localUpdated)) {
      map.set(remote.id, {
        id: remote.id,
        note: remote.note,
        details: remote.details != null ? remote.details : local?.details || "",
        attachments: Array.isArray(remote.attachments)
          ? remote.attachments
          : local?.attachments || [],
        rounds: remote.rounds,
        minutes: remote.minutes,
        device: remote.device || "",
        startedAt: remote.startedAt || null,
        endedAt: remote.endedAt || null,
        updatedAt: remote.updatedAt || remote.endedAt || null,
        deleted: remote.deleted,
      });
    }
  }
  return [...map.values()].sort((a, b) => {
    const ta = new Date(a.endedAt || a.startedAt || 0).getTime();
    const tb = new Date(b.endedAt || b.startedAt || 0).getTime();
    return tb - ta;
  });
}

export function deviceLabel(): string {
  // Keep in sync with HomeScreen foreign-device checks.
  try {
    // Lazy require keeps session helpers usable in plain tests.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Platform } = require("react-native") as {
      Platform: { OS: string };
    };
    if (Platform.OS === "ios") return "TickNote iOS";
    if (Platform.OS === "android") return "TickNote Android";
  } catch {
    /* ignore */
  }
  return "TickNote Mobile";
}

function parseNoteDurationPrefix(text: string): {
  minutes: number;
  note: string;
} | null {
  const match = String(text || "").match(
    /^\s*(?:(\d+)h(\d+(?:\.\d+)?)m|(\d+)h|(\d+(?:\.\d+)?)m)\s*(.*)$/i
  );
  if (!match) return null;
  let minutes = 0;
  if (match[1] != null) {
    minutes = Number(match[1]) * 60 + Number(match[2] || 0);
  } else if (match[3] != null) {
    minutes = Number(match[3]) * 60;
  } else {
    minutes = Number(match[4] || 0);
  }
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  return {
    minutes: Math.round(minutes * 10) / 10,
    note: String(match[5] || "").trim(),
  };
}

function parseNotePipeSegments(
  note: string
): Array<{ minutes: number | null; note: string }> | null {
  const text = String(note || "").trim();
  if (!text.includes("|")) return null;
  const parts = text
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;
  const segments = parts.map((part) => {
    const parsed = parseNoteDurationPrefix(part);
    if (!parsed) return { minutes: null, note: part };
    return {
      minutes: parsed.minutes,
      note: parsed.note || "未命名",
    };
  });
  if (!segments.some((seg) => seg.minutes != null && seg.minutes > 0)) {
    return null;
  }
  return segments;
}

function allocatePipeSegmentMinutes(
  segments: Array<{ minutes: number | null; note: string }>,
  totalMinutes: number
): number[] {
  const total = Math.max(0, Math.round((Number(totalMinutes) || 0) * 10) / 10);
  const allocated = segments.map(() => 0);
  let remaining = total;
  for (let i = 0; i < segments.length; i += 1) {
    if (segments[i].minutes == null) continue;
    const want = Math.max(0, Number(segments[i].minutes) || 0);
    const take = Math.min(want, remaining);
    allocated[i] = take;
    remaining = Math.round((remaining - take) * 10) / 10;
  }
  const unfixed: number[] = [];
  for (let i = 0; i < segments.length; i += 1) {
    if (segments[i].minutes == null) unfixed.push(i);
  }
  if (unfixed.length > 0) {
    const idx = unfixed[unfixed.length - 1];
    allocated[idx] = Math.round((allocated[idx] + remaining) * 10) / 10;
  } else if (remaining > 0 && segments.length > 0) {
    const last = segments.length - 1;
    allocated[last] = Math.round((allocated[last] + remaining) * 10) / 10;
  }
  return allocated;
}

export function createFinishedSession(input: {
  note: string;
  startedAt: string;
  endedAt: string;
  rounds?: number;
}): Session {
  return createFinishedSessions(input)[0];
}

/** Create one or more sessions; notes like `6m 吃饭|睡觉` split the range. */
export function createFinishedSessions(input: {
  note: string;
  startedAt: string;
  endedAt: string;
  rounds?: number;
}): Session[] {
  const started = new Date(input.startedAt).getTime();
  const ended = new Date(input.endedAt).getTime();
  const totalMinutes = Math.max(
    0.1,
    Math.round(((ended - started) / 60000) * 10) / 10
  );
  const device = deviceLabel();
  const totalRounds = Math.max(1, input.rounds || 1);
  const baseNote = input.note.trim() || "未命名";
  const segments = parseNotePipeSegments(baseNote);

  const makeOne = (
    note: string,
    startedAt: string,
    endedAt: string,
    minutes: number,
    rounds: number
  ): Session => ({
    id: newId(),
    note,
    rounds: Math.max(1, rounds),
    minutes,
    device,
    startedAt,
    endedAt,
    updatedAt: endedAt,
  });

  if (!segments) {
    return [
      makeOne(baseNote, input.startedAt, input.endedAt, totalMinutes, totalRounds),
    ];
  }

  const allocated = allocatePipeSegmentMinutes(segments, totalMinutes);
  const pieces: Array<{ note: string; minutes: number }> = [];
  for (let i = 0; i < segments.length; i += 1) {
    if (allocated[i] < 0.2) continue;
    pieces.push({
      note: String(segments[i].note || "").trim() || "未命名",
      minutes: allocated[i],
    });
  }
  if (pieces.length <= 1) {
    const note = pieces[0]?.note || baseNote;
    return [
      makeOne(note, input.startedAt, input.endedAt, totalMinutes, totalRounds),
    ];
  }

  const sumMins = pieces.reduce((sum, piece) => sum + piece.minutes, 0) || 1;
  const totalMs = Math.max(0, ended - started);
  let cursor = started;
  let roundsLeft = totalRounds;
  const out: Session[] = [];
  for (let i = 0; i < pieces.length; i += 1) {
    const isLast = i === pieces.length - 1;
    let sliceMs: number;
    if (isLast) {
      sliceMs = Math.max(0, ended - cursor);
    } else {
      sliceMs = Math.round((totalMs * pieces[i].minutes) / sumMins);
      sliceMs = Math.min(sliceMs, Math.max(0, ended - cursor));
    }
    const segStart = cursor;
    const segEnd = cursor + sliceMs;
    cursor = segEnd;
    let rounds: number;
    if (isLast) {
      rounds = Math.max(1, roundsLeft);
    } else {
      rounds = Math.max(
        1,
        Math.min(
          roundsLeft,
          Math.round((totalRounds * pieces[i].minutes) / sumMins) || 1
        )
      );
      roundsLeft = Math.max(0, roundsLeft - rounds);
    }
    const minutes = Math.max(
      0.1,
      Math.round(((segEnd - segStart) / 60000) * 10) / 10
    );
    out.push(
      makeOne(
        pieces[i].note,
        new Date(segStart).toISOString(),
        new Date(segEnd).toISOString(),
        minutes,
        rounds
      )
    );
  }
  return out;
}
