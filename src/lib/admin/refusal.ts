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
