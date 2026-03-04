import type { SessionHeaders } from "./sessionHeaders.types";

export const JSON_CONTENT_TYPE_HEADERS = {
  "content-type": "application/json"
} as const;

function mergeHeaders<TBase extends object, TExtra extends object>(base: TBase, extra: TExtra): TBase & TExtra {
  return {
    ...base,
    ...extra
  };
}

export function withSessionHeaders(sessionHeaders: SessionHeaders) {
  return mergeHeaders({}, sessionHeaders);
}

export function withJsonContentType(sessionHeaders: SessionHeaders) {
  return mergeHeaders(sessionHeaders, JSON_CONTENT_TYPE_HEADERS);
}

export function withAdminRole(sessionHeaders: SessionHeaders) {
  // Legacy x-user-role header removed; admin role is now encoded in JWT
  return sessionHeaders;
}

export function withAdminJsonContentType(sessionHeaders: SessionHeaders) {
  return mergeHeaders(sessionHeaders, JSON_CONTENT_TYPE_HEADERS);
}
