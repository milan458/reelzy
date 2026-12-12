/** An error a user can cause. The CLI prints its message as one line and exits 1. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}
