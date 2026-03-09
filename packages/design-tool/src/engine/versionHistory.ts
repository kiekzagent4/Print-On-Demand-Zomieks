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

  return {
    versions: [...history.versions, version],
    currentVersionId: version.id,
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
    return {
      versions: (data.versions ?? []).map((v: DesignVersion) => ({
        ...v,
        thumbnail: null,
      })),
      currentVersionId: data.currentVersionId ?? null,
    };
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
