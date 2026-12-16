export class AppProblem extends Error {
  constructor(
    public status: number,
    public code: string,
    public detail = "The request could not be completed.",
  ) {
    super(code);
  }
}

export function fail(status: number, code: string, detail?: string): never {
  throw new AppProblem(status, code, detail);
}
