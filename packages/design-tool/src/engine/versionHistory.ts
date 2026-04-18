/* ------------------------------------------------------------------ *
 *  F25: Design Versioning — save and manage design versions           *
 * ------------------------------------------------------------------ */

import type { DesignState, SerializedObject } from "./types";

export interface DesignVersion {
  id: string;
  name: string;
  timestamp: number;
  state: DesignState;
  /** Auto-generated thumbnail (data URL). Null until generated. */
  thumbnail: string | null;
}

export interface VersionHistory {
  versions: DesignVersion[];
  currentVersionId: string | null;
}

/**
 * Cap on retained versions. Each version deep-clones the full design state —
 * without a cap, long editing sessions accumulate unbounded memory (hundreds
 * of MB for image-heavy designs). Oldest versions are dropped first.
 */
const MAX_VERSIONS = 50;

/** Generate a unique version ID. */
function versionId(): string {
  return `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

/** Create a new version history instance. */
export function createVersionHistory(): VersionHistory {
  return { versions: [], currentVersionId: null };
}

/** Add a new version to the history. */
export function addVersion(
  history: VersionHistory,
  state: DesignState,
  name?: string,
): VersionHistory {
  const version: DesignVersion = {
    id: versionId(),
    name: name ?? `v${history.versions.length + 1}`,
    timestamp: Date.now(),
    state: JSON.parse(JSON.stringify(state)), // deep clone
    thumbnail: null,
  };

  // Ring-buffer semantics: trim oldest once we exceed MAX_VERSIONS.
  const appended = [...history.versions, version];
  const trimmed = appended.length > MAX_VERSIONS
    ? appended.slice(appended.length - MAX_VERSIONS)
    : appended;

  return {
    versions: trimmed,
    // New version is always the head — so the pointer is never orphaned by
    // trimming. (Without this explicit override the pointer could still be
    // valid, but an `addVersion` after a restore-to-older-then-edit would
    // leave the pointer at whatever restoreVersion set it to, which may
    // have just been trimmed.)
    currentVersionId: version.id,
  };
}

/**
 * Reconcile a version history so `currentVersionId` points at an entry that
 * still exists. Use after any external mutation (imports, deserialize, crash
 * recovery) that might have left the pointer dangling.
 */
export function compactVersionHistory(history: VersionHistory): VersionHistory {
  if (!history.currentVersionId) return history;
  const stillExists = history.versions.some((v) => v.id === history.currentVersionId);
  if (stillExists) return history;
  return {
    ...history,
    currentVersionId: history.versions.length > 0
      ? history.versions[history.versions.length - 1].id
      : null,
  };
}

/** Rename a version. */
export function renameVersion(
  history: VersionHistory,
  versionId: string,
  newName: string,
): VersionHistory {
  return {
    ...history,
    versions: history.versions.map((v) =>
      v.id === versionId ? { ...v, name: newName } : v,
    ),
  };
}

/** Restore a version by ID. Returns the design state to load. */
export function restoreVersion(
  history: VersionHistory,
  versionId: string,
): { history: VersionHistory; state: DesignState } | null {
  const version = history.versions.find((v) => v.id === versionId);
  if (!version) return null;

  return {
    history: { ...history, currentVersionId: versionId },
    state: JSON.parse(JSON.stringify(version.state)),
  };
}

/** Delete a version by ID. */
export function deleteVersion(
  history: VersionHistory,
  versionId: string,
): VersionHistory {
  const filtered = history.versions.filter((v) => v.id !== versionId);
  return {
    versions: filtered,
    currentVersionId:
      history.currentVersionId === versionId
        ? (filtered.length > 0 ? filtered[filtered.length - 1].id : null)
        : history.currentVersionId,
  };
}

/** Serialize version history for storage (e.g., in D1). */
export function serializeVersionHistory(history: VersionHistory): string {
  return JSON.stringify({
    versions: history.versions.map((v) => ({
      id: v.id,
      name: v.name,
      timestamp: v.timestamp,
      state: v.state,
      // Omit thumbnails from serialization (too large)
    })),
    currentVersionId: history.currentVersionId,
  });
}

/** Deserialize version history from storage. */
export function deserializeVersionHistory(json: string): VersionHistory {
  try {
    const data = JSON.parse(json);
    const history: VersionHistory = {
      versions: (data.versions ?? []).map((v: DesignVersion) => ({
        ...v,
        thumbnail: null,
      })),
      currentVersionId: data.currentVersionId ?? null,
    };
    // Fix a dangling pointer left over from a previous serialize where the
    // version buffer was trimmed or a version id changed.
    return compactVersionHistory(history);
  } catch {
    return createVersionHistory();
  }
}

/** Compare two design states to check if they differ. */
export function statesEqual(a: DesignState, b: DesignState): boolean {
  if (a.tshirtColor !== b.tshirtColor) return false;
  if (a.objects.length !== b.objects.length) return false;
  return JSON.stringify(a.objects) === JSON.stringify(b.objects);
}
