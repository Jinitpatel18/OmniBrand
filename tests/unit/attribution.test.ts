import {
  calculateAttributionCredit,
  Touchpoint,
} from "@/lib/analytics/attribution-engine";

export async function runAttributionTest() {
  console.log("▶ Running Unit Test: Attribution Mathematical Models...");

  const journey: Touchpoint[] = [
    { channel: "Google Search", timestamp: 100 },
    { channel: "Instagram", timestamp: 200 },
    { channel: "Email", timestamp: 300 },
    { channel: "WhatsApp", timestamp: 400 },
  ];
  const value = 1000;

  // First Touch: 100% to Google Search
  const ft = calculateAttributionCredit(journey, "FIRST_TOUCH", value);
  if (ft["Google Search"] !== 1000 || ft["WhatsApp"] !== 0) {
    throw new Error("First Touch attribution math incorrect");
  }

  // Last Touch: 100% to WhatsApp
  const lt = calculateAttributionCredit(journey, "LAST_TOUCH", value);
  if (lt["WhatsApp"] !== 1000 || lt["Google Search"] !== 0) {
    throw new Error("Last Touch attribution math incorrect");
  }

  // Linear: 250 each across 4 channels
  const lin = calculateAttributionCredit(journey, "LINEAR", value);
  if (lin["Google Search"] !== 250 || lin["WhatsApp"] !== 250) {
    throw new Error("Linear attribution math incorrect");
  }

  // Position Based: 400 Google Search, 400 WhatsApp, 100 Instagram, 100 Email
  const pb = calculateAttributionCredit(journey, "POSITION_BASED", value);
  if (pb["Google Search"] !== 400 || pb["WhatsApp"] !== 400 || pb["Instagram"] !== 100 || pb["Email"] !== 100) {
    throw new Error("Position-Based attribution math incorrect");
  }

  console.log("  ✔ First Touch, Last Touch, Linear, and Position-Based models verified.");
  return true;
}
