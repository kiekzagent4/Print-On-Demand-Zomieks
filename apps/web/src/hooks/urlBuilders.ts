export function joinApiUrl(apiBaseUrl: string, endpoint: string) {
  return `${apiBaseUrl}${endpoint}`;
}

export function joinApiUrlWithEncodedId(apiBaseUrl: string, endpointBase: string, id: string) {
  return `${apiBaseUrl}${endpointBase}/${encodeURIComponent(id)}`;
}
