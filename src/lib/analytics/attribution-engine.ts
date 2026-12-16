/**
 * Domain Service: Multi-Touch Attribution Engine
 * Implements deterministic attribution mathematical models:
 * - FIRST_TOUCH: 100% credit to first touchpoint
 * - LAST_TOUCH: 100% credit to last converting touchpoint
 * - LINEAR: Equal distribution across all touchpoints
 * - POSITION_BASED (U-Shaped): 40% first, 40% last, 20% split among intermediate touchpoints
 */

export interface Touchpoint {
  channel: string;
  timestamp: number;
}

export type AttributionModel =
  | "FIRST_TOUCH"
  | "LAST_TOUCH"
  | "LINEAR"
  | "POSITION_BASED";

export function calculateAttributionCredit(
  touchpoints: Touchpoint[],
  model: AttributionModel,
  totalConversionValue: number
): Record<string, number> {
  const result: Record<string, number> = {};
  if (!touchpoints || touchpoints.length === 0) return result;

  touchpoints.forEach((t) => (result[t.channel] = 0));

  if (model === "FIRST_TOUCH") {
    const first = touchpoints[0];
    result[first.channel] = totalConversionValue;
    return result;
  }

  if (model === "LAST_TOUCH") {
    const last = touchpoints[touchpoints.length - 1];
    result[last.channel] = totalConversionValue;
    return result;
  }

  if (model === "LINEAR") {
    const split = totalConversionValue / touchpoints.length;
    touchpoints.forEach((t) => {
      result[t.channel] = (result[t.channel] || 0) + split;
    });
    return result;
  }

  if (model === "POSITION_BASED") {
    if (touchpoints.length === 1) {
      result[touchpoints[0].channel] = totalConversionValue;
      return result;
    }
    if (touchpoints.length === 2) {
      result[touchpoints[0].channel] = totalConversionValue * 0.5;
      result[touchpoints[1].channel] = totalConversionValue * 0.5;
      return result;
    }

    // 40% first, 40% last, 20% divided among middle touchpoints
    const first = touchpoints[0];
    const last = touchpoints[touchpoints.length - 1];
    const middleCount = touchpoints.length - 2;
    const middleSplit = (totalConversionValue * 0.2) / middleCount;

    result[first.channel] = (result[first.channel] || 0) + totalConversionValue * 0.4;
    result[last.channel] = (result[last.channel] || 0) + totalConversionValue * 0.4;

    for (let i = 1; i < touchpoints.length - 1; i++) {
      result[touchpoints[i].channel] = (result[touchpoints[i].channel] || 0) + middleSplit;
    }

    return result;
  }

  return result;
}

