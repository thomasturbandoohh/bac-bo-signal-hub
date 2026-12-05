import { describe, expect, it } from "vitest";
import { checkoutProblem, DEFAULT_CHECKOUT, qrSrc } from "./checkout";

describe("checkout settings", () => {
  it("accepts the defaults", () => {
    expect(checkoutProblem(DEFAULT_CHECKOUT)).toBeNull();
  });
  it("needs a price and at least one payment method", () => {
    expect(checkoutProblem({ ...DEFAULT_CHECKOUT, price_kz: 0 })).toMatch(/preço/);
    expect(checkoutProblem({ ...DEFAULT_CHECKOUT, show_qr: false, show_reference: false })).toMatch(
      /forma de pagamento/,
    );
  });
  it("only asks for entity/reference when that method is on", () => {
    expect(checkoutProblem({ ...DEFAULT_CHECKOUT, show_reference: false, entity: "" })).toBeNull();
    expect(checkoutProblem({ ...DEFAULT_CHECKOUT, entity: "" })).toMatch(/entidade/);
  });
  it("uses the original QR until a new one is uploaded", () => {
    expect(qrSrc(DEFAULT_CHECKOUT)).toBe("/pagamento-qr.png");
    expect(qrSrc({ ...DEFAULT_CHECKOUT, qr_url: "https://x/qr.png" })).toBe("https://x/qr.png");
  });
});
