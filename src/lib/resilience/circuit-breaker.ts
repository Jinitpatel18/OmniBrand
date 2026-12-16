/**
 * Microsoft Cloud Architecture Pattern: Circuit Breaker & Resilience Pipeline
 * Protects downstream services (Meta, Ayrshare, SMSCloud, AI Gateway) from cascading failures.
 * 
 * States:
 * - CLOSED: Normal healthy operation.
 * - OPEN: Downstream service is failing; fail-fast immediately without network calls.
 * - HALF_OPEN: Cooldown elapsed; trial request evaluates if service has recovered.
 */

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerOptions {
  failureThreshold?: number; // Consecutive failures before opening (default: 5)
  cooldownPeriodMs?: number; // Time in OPEN state before testing recovery (default: 30000ms)
  timeoutMs?: number;        // Request timeout before treating as failure (default: 10000ms)
}

export class CircuitBreakerOpenError extends Error {
  statusCode: number;
  serviceName: string;
  nextRetryTime: number;

  constructor(serviceName: string, nextRetryTime: number) {
    const waitSeconds = Math.ceil((nextRetryTime - Date.now()) / 1000);
    super(
      `Circuit breaker for '${serviceName}' is OPEN. Downstream service unavailable. Try again in ${waitSeconds}s.`
    );
    this.name = "CircuitBreakerOpenError";
    this.statusCode = 503; // Service Unavailable
    this.serviceName = serviceName;
    this.nextRetryTime = nextRetryTime;
  }
}

export class CircuitBreaker {
  readonly serviceName: string;
  private state: CircuitState = "CLOSED";
  private failureCount = 0;
  private successCount = 0;
  private lastFailureTime = 0;
  private tripCount = 0;

  private readonly failureThreshold: number;
  private readonly cooldownPeriodMs: number;
  private readonly timeoutMs: number;

  constructor(serviceName: string, options: CircuitBreakerOptions = {}) {
    this.serviceName = serviceName;
    this.failureThreshold = options.failureThreshold ?? 5;
    this.cooldownPeriodMs = options.cooldownPeriodMs ?? 30_000;
    this.timeoutMs = options.timeoutMs ?? 10_000;
  }

  getState(): CircuitState {
    if (this.state === "OPEN") {
      const now = Date.now();
      if (now - this.lastFailureTime > this.cooldownPeriodMs) {
        this.state = "HALF_OPEN";
      }
    }
    return this.state;
  }

  getMetrics() {
    return {
      service: this.serviceName,
      state: this.getState(),
      failureCount: this.failureCount,
      successCount: this.successCount,
      tripCount: this.tripCount,
      lastFailureTime: this.lastFailureTime > 0 ? new Date(this.lastFailureTime).toISOString() : null,
    };
  }

  /**
   * Executes a remote operation wrapped in the circuit breaker policy.
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const currentState = this.getState();

    if (currentState === "OPEN") {
      const nextRetry = this.lastFailureTime + this.cooldownPeriodMs;
      throw new CircuitBreakerOpenError(this.serviceName, nextRetry);
    }

    try {
      // Execute with timeout promise race
      const result = await Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Operation timed out after ${this.timeoutMs}ms`)), this.timeoutMs)
        ),
      ]);

      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess() {
    this.failureCount = 0;
    this.successCount += 1;
    if (this.state === "HALF_OPEN") {
      this.state = "CLOSED";
    }
  }

  private onFailure() {
    this.failureCount += 1;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.failureThreshold || this.state === "HALF_OPEN") {
      this.state = "OPEN";
      this.tripCount += 1;
    }
  }

  reset() {
    this.state = "CLOSED";
    this.failureCount = 0;
    this.lastFailureTime = 0;
  }
}

// Global registry of circuit breakers by provider
const CIRCUIT_REGISTRY = new Map<string, CircuitBreaker>();

export function getCircuitBreaker(serviceName: string, options?: CircuitBreakerOptions): CircuitBreaker {
  const normalized = serviceName.toUpperCase();
  let breaker = CIRCUIT_REGISTRY.get(normalized);
  if (!breaker) {
    breaker = new CircuitBreaker(normalized, options);
    CIRCUIT_REGISTRY.set(normalized, breaker);
  }
  return breaker;
}

export function getAllCircuitMetrics() {
  return Array.from(CIRCUIT_REGISTRY.values()).map((b) => b.getMetrics());
}

