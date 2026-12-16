import type { Redis } from "ioredis";
import { digest } from "./crypto.js";
import { fail } from "./problem.js";

const script = `
local current=redis.call('HMGET',KEYS[1],'tokens','time')
local now=tonumber(ARGV[1]); local capacity=tonumber(ARGV[2]); local rate=tonumber(ARGV[3])
local tokens=math.min(capacity,tonumber(current[1]) or capacity)
local previous=tonumber(current[2]) or now
tokens=math.min(capacity,tokens+math.max(0,now-previous)*rate)
local permitted=0
if tokens>=1 then tokens=tokens-1; permitted=1 end
redis.call('HSET',KEYS[1],'tokens',tokens,'time',now)
redis.call('PEXPIRE',KEYS[1],math.ceil(capacity/rate)+1000)
return permitted`;

export class RateLimit {
  constructor(
    private redis: Redis,
    private namespace: string,
  ) {}
  async take(key: string, capacity: number, perMinute: number) {
    try {
      if (
        (await this.redis.eval(
          script,
          1,
          `${this.namespace}:rate:${digest(key)}`,
          Date.now(),
          capacity,
          perMinute / 60000,
        )) !== 1
      )
        fail(429, "rate_limited");
    } catch (error) {
      if (error instanceof Error && error.message === "rate_limited")
        throw error;
      fail(503, "authorization_state_unavailable");
    }
  }
}
