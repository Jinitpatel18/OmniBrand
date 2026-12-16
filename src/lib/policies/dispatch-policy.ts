/**
 * Domain Service: Channel Dispatch Policy & Regulatory Compliance Gate
 * Enforces TCPA, GDPR, and Meta WhatsApp 24-Hour Customer Care Window rules.
 */

export interface PolicyGateContext {
  channel: string;
  hasExplicitConsent: boolean;
  isWithin24hWindow: boolean;
  isTemplateApproved: boolean;
  recipientId?: string;
}

export interface PolicyEvaluationResult {
  allowed: boolean;
  reason?: string;
  code?: string;
}

export class PolicyViolationError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, code = "POLICY_VIOLATION") {
    super(message);
    this.name = "PolicyViolationError";
    this.statusCode = 422; // 422 Unprocessable Entity
    this.code = code;
  }
}

/**
 * Evaluates whether outbound messaging/publishing to a specific channel is legally & policy compliant.
 */
export function evaluateDispatchPolicy(ctx: PolicyGateContext): PolicyEvaluationResult {
  const normalizedChannel = ctx.channel.toUpperCase();

  // 1. Mandatory Explicit Consent Invariant (GDPR / TCPA / CASL)
  if (!ctx.hasExplicitConsent) {
    return {
      allowed: false,
      code: "CONSENT_MISSING",
      reason: `POLICY_VIOLATION: Recipient lacks verified opt-in consent for channel '${normalizedChannel}'`,
    };
  }

  // 2. WhatsApp Business Platform Policy Invariant (24-Hour Service Window)
  if (normalizedChannel === "WHATSAPP") {
    if (!ctx.isWithin24hWindow && !ctx.isTemplateApproved) {
      return {
        allowed: false,
        code: "WHATSAPP_24H_VIOLATION",
        reason:
          "WHATSAPP_24H_VIOLATION: Non-template outbound messaging blocked outside 24h customer session",
      };
    }
  }

  return { allowed: true };
}

/**
 * Asserts that a dispatch is compliant, throwing a PolicyViolationError if violated.
 */
export function assertDispatchPolicy(ctx: PolicyGateContext): void {
  const result = evaluateDispatchPolicy(ctx);
  if (!result.allowed) {
    throw new PolicyViolationError(result.reason || "Dispatch policy violation", result.code);
  }
}

