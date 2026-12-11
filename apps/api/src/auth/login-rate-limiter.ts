import { Injectable } from '@nestjs/common';

type Limited = { allowed: false; retryAfter: number };
type Allowed = { allowed: true };

@Injectable()
export class LoginRateLimiter {
  private hits = new Map<string, number[]>();
  private limit = Number(process.env.LOGIN_RATE_LIMIT ?? 10);
  private windowMs = Number(process.env.LOGIN_RATE_WINDOW_SECONDS ?? 60) * 1000;

  configure(limit: number, windowMs: number): void {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  reset(): void {
    this.hits.clear();
  }

  consume(key: string): Allowed | Limited {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((stamp) => now - stamp < this.windowMs);
    const oldest = recent[0];
    if (oldest !== undefined && recent.length >= this.limit) {
      const retryAfter = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.hits.set(key, recent);
      return { allowed: false, retryAfter };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true };
  }
}
