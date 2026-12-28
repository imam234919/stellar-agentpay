import { createHash } from "node:crypto";

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Canonical receipt for one paid API call. Hash is what goes on-chain. */
export function makeReceipt({ job, provider, amountXlm, result }) {
  const receipt = {
    job,
    provider,
    amountXlm: String(amountXlm),
    result,
    issuedAt: new Date().toISOString(),
  };
  const hash = createHash("sha256").update(stable(receipt)).digest("hex");
  return { receipt, hash };
}

export function verifyReceipt(receipt, expectedHash) {
  return createHash("sha256").update(stable(receipt)).digest("hex") === expectedHash;
}
