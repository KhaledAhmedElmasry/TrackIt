import { ValidationError } from "../errors/app-error";

/** The body of a request, or an error that says it is not JSON. */
export async function readJson(req: Request): Promise<unknown> {
  return req.json().catch(() => {
    throw new ValidationError("The request is not valid JSON");
  });
}
