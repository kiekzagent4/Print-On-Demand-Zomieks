export type TrackOrderPayload = {
  status: string;
  fulfillmentStatus?: string;
  etaBusinessDays: string;
};

export function getTrackOrderDisplayStatus(payload: TrackOrderPayload) {
  return payload.fulfillmentStatus || payload.status;
}

export function formatTrackOrderResult(payload: TrackOrderPayload) {
  return `Status: ${payload.status} | Fulfillment: ${payload.fulfillmentStatus || "n/a"} | ETA: ${payload.etaBusinessDays} business days`;
}
