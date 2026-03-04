type SetErrorMessage = (message: string) => void;

export type CommonHookArgs = {
  apiBaseUrl: string;
  onError: SetErrorMessage;
  clearError: () => void;
};

export function useCommonHookArgs(apiBaseUrl: string, setErrorMessage: SetErrorMessage): CommonHookArgs {
  const clearError = () => setErrorMessage("");

  return {
    apiBaseUrl,
    onError: setErrorMessage,
    clearError
  };
}
