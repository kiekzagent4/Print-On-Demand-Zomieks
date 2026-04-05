export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "include" as RequestCredentials });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function fetchJsonIfOk<T>(url: string, init?: RequestInit): Promise<T | null> {
  const response = await fetch(url, { ...init, credentials: "include" as RequestCredentials });
  if (!response.ok) {
    return null;
  }
  return (await response.json()) as T;
}

export async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export async function readJsonIfOk<T>(response: Response): Promise<T | null> {
  if (!response.ok) {
    return null;
  }
  return readJson<T>(response);
}

export async function readErrorMessage(response: Response, fallbackMessage: string): Promise<string> {
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  return payload.error || fallbackMessage;
}
