import { SystemClock } from "@lib/system-clock/system-clock";

/**
 * A SystemClock whose "now" is set explicitly, typically from a request header.
 * Call setNow() before every request to inject the X-Now value.
 * Falls back to the real wall clock if no value has been set yet.
 */
export class HeaderClock implements SystemClock {
  private current: Date = new Date();

  setNow(date: Date): void {
    this.current = date;
  }

  now(): Date {
    return this.current;
  }
}
