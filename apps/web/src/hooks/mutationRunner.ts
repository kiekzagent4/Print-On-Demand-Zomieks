import type { MutationErrorMessage, MutationRequest } from "./mutation.types";

type RunMutationArgs = {
  request: MutationRequest;
  errorMessage: MutationErrorMessage;
  onError: (message: string) => void;
  onSuccess?: (response: Response) => Promise<void> | void;
};

export async function runMutation({ request, errorMessage, onError, onSuccess }: RunMutationArgs) {
  const response = await request();

  if (!response.ok) {
    const resolvedError = typeof errorMessage === "function" ? await errorMessage(response) : errorMessage;
    onError(resolvedError);
    return;
  }

  await onSuccess?.(response);
}
