export type MutationRequest = () => Promise<Response>;

export type MutationErrorMessage = string | ((response: Response) => Promise<string>);
