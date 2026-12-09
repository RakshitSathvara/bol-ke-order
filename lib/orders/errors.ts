/** Why an order could not be read or changed; lib/orders/http.ts turns it into a response. */
export class OrderError extends Error {
  constructor(
    readonly code:
      | "not_found"
      | "not_draft"
      | "not_ready" // empty, or a question is still open
      | "not_allowed"
      | "invalid_lines"
      | "invalid_line"
      | "server",
  ) {
    super(code);
    this.name = "OrderError";
  }
}
