export type ApiErrorKind = "http" | "unauthorized" | "network" | "aborted" | "protocol";

export const MESSAGES = {
  generic: "Something went wrong on our side. Please try again.",
  unauthorized: "Please sign in again.",
  network: "You seem to be offline. Check your connection and try again.",
  aborted: "Stopped.",
  server: "Twiggy is having trouble right now. Please try again in a moment.",
} as const;

export class ApiError extends Error {
  constructor(
    public kind: ApiErrorKind,
    message: string,
    public status?: number,
    public code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
