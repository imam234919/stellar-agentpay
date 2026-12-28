import { test } from "node:test";
import assert from "node:assert/strict";
import { makeReceipt, verifyReceipt } from "./receipt.mjs";

test("receipt hash verifies and tampering fails", () => {
  const { receipt, hash } = makeReceipt({
    job: "weather-oracle:Jakarta",
    provider: "GTEST",
    amountXlm: "1",
    result: { tempC: 31 },
  });
  assert.equal(verifyReceipt(receipt, hash), true);
  assert.equal(verifyReceipt({ ...receipt, result: { tempC: 99 } }, hash), false);
});
