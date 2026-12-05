import { describe, expect, it } from "vitest";
import { DEFAULT_CHECKOUT, qrSrc } from "./checkout";

describe("checkout", () => {
  it("is fixed at 5.000 Kz with both payment methods", () => {
    expect(DEFAULT_CHECKOUT.price_kz).toBe(5000);
    expect(DEFAULT_CHECKOUT.show_qr).toBe(true);
    expect(DEFAULT_CHECKOUT.show_reference).toBe(true);
  });
  it("uses the PayPay card QR", () => {
    expect(qrSrc(DEFAULT_CHECKOUT)).toBe("/pagamento-qr.png");
  });
});
