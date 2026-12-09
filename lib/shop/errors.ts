/** A request the stores refuse; lib/shop/http.ts turns it into a response. */
export class ShopError extends Error {
  constructor(readonly code: "not_found" | "conflict" | "server") {
    super(code);
    this.name = "ShopError";
  }
}

/** Something sent is missing or wrong; `field` says what. */
export class FieldError extends Error {
  constructor(readonly field: string) {
    super(field);
    this.name = "FieldError";
  }
}

export const fail = (label: string, code?: string): never => {
  console.error(`store: ${label} failed`, code ?? "");
  throw new ShopError("server");
};
