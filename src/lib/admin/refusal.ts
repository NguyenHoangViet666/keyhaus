import { isDuplicateKeyError } from "@/lib/db/retry";

/**
 * Thrown by admin services inside a transaction when a rule says no: the
 * transaction rolls back and `adminAction` shows the message to the user.
 */
export class Refusal extends Error {
  constructor(
    message: string,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "Refusal";
  }
}

/** A refusal about one field of the form. */
export const fieldRefusal = (field: string, message: string): Refusal =>
  new Refusal(message, { [field]: [message] });

/** One refusal out of `{ field: message }`; null when there is no problem. */
export function problemRefusal(
  problems: Readonly<Record<string, string | undefined>>,
): Refusal | null {
  const fieldErrors: Record<string, string[]> = {};
  for (const [field, message] of Object.entries(problems)) {
    if (message) fieldErrors[field] = [message];
  }
  const [first] = Object.values(fieldErrors).flat();
  return first ? new Refusal(first, fieldErrors) : null;
}

/**
 * Services look for a taken name first and say which field it is. Two people
 * saving the same one in the same moment still meet at the unique index.
 */
export async function refuseDuplicate<T>(
  run: Promise<T>,
  message: string,
): Promise<T> {
  try {
    return await run;
  } catch (error) {
    if (isDuplicateKeyError(error)) throw new Refusal(message);
    throw error;
  }
}
