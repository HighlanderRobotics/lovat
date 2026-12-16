export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class NetworkError extends Error {}

export function isTemporaryReadError(error: unknown) {
  return error instanceof NetworkError || error instanceof ApiError &&
    [408, 429, 500, 502, 503, 504].includes(error.status);
}
