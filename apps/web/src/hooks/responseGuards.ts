export function ensureResponseOk(response: Response, onError: (message: string) => void, errorMessage: string) {
  if (response.ok) {
    return true;
  }

  onError(errorMessage);
  return false;
}
