import {describe, it, expect, beforeAll} from 'vitest';
import handle from './handle';
import {State} from './state';
import {Payload} from './payload';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';

// X-Now is injected through the clock: the command's createdAt is the time Santa sends
class SettableClock implements SystemClock {
  current = new Date('2026-12-01T18:00:00.000Z');
  now(): Date { return this.current; }
}
const clock = new SettableClock();
let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeAll(() => initializeMessageFactory(clock, new CounterUuidGenerator()));

const REVEAL = '2026-12-24T18:00:00Z';

const cmd = (now: string, venue = 'the old mill', revealAt = REVEAL) => {
  clock.current = new Date(now);
  return messageFactory().makeCommand<Payload>('AdventVibes.SetVenue', {party: 'p1', venue, revealAt}, {});
};
const state = (venue?: string, revealAt?: string): State => ({party: 'p1', venue, revealAt});

describe('set-venue handle', () => {
  it('first venue, revealAt in the future', () => {
    const r = handle(cmd('2026-12-01T18:00:00Z'), state());
    expect(r.events).toHaveLength(1);
    expect(r.events[0].name).toBe('AdventVibes.VenueSet');
    expect(r.events[0].payload).toEqual({party: 'p1', venue: 'the old mill', revealAt: REVEAL});
  });

  it('another venue before revealAt: latest wins', () => {
    const r = handle(cmd('2026-12-02T18:00:00Z', 'the barn'), state('the old mill', REVEAL));
    expect(r.events[0].payload).toEqual({party: 'p1', venue: 'the barn', revealAt: REVEAL});
  });

  it('moves revealAt before it is reached', () => {
    const r = handle(cmd('2026-12-02T18:00:00Z', 'the old mill', '2026-12-25T18:00:00Z'), state('the old mill', REVEAL));
    expect(r.events[0].payload).toMatchObject({revealAt: '2026-12-25T18:00:00Z'});
  });

  it('one minute before revealAt is accepted', () => {
    const r = handle(cmd('2026-12-24T17:59:00Z', 'the barn'), state('the old mill', REVEAL));
    expect(r.events).toHaveLength(1);
  });

  it('exactly at revealAt is rejected', () => {
    expect(() => handle(cmd('2026-12-24T18:00:00Z', 'the barn'), state('the old mill', REVEAL)))
      .toThrow('revealed');
  });

  it('after revealAt is rejected', () => {
    expect(() => handle(cmd('2026-12-25T10:00:00Z', 'the barn'), state('the old mill', REVEAL)))
      .toThrow('revealed');
  });

  it('revealed, new call has revealAt in the future: still rejected', () => {
    expect(() => handle(cmd('2026-12-25T10:00:00Z', 'the barn', '2027-01-01T00:00:00Z'), state('the old mill', REVEAL)))
      .toThrow('revealed');
  });

  it('first venue with revealAt already in the past is accepted', () => {
    const r = handle(cmd('2026-12-30T10:00:00Z', 'the barn', '2026-12-24T18:00:00Z'), state());
    expect(r.events).toHaveLength(1);
  });

  it('same venue and same revealAt: no event', () => {
    expect(handle(cmd('2026-12-02T18:00:00Z'), state('the old mill', REVEAL)).events).toEqual([]);
  });

  it('party not started is rejected', () => {
    expect(() => handle(cmd('2026-12-02T18:00:00Z'), {party: undefined, venue: undefined, revealAt: undefined}))
      .toThrow('party-not-started');
  });
});
