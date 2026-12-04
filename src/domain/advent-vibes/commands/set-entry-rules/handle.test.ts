import {describe, it, expect, beforeAll} from 'vitest';
import handle from './handle';
import {State} from './state';
import {Payload} from './payload';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';

class FixedClock implements SystemClock {
  now(): Date { return new Date('2026-12-01T18:00:00.000Z'); }
}
let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeAll(() => initializeMessageFactory(new FixedClock(), new CounterUuidGenerator()));

const CLOSES = '2026-12-24T20:00:00Z';
const cmd = (capacity: number, closesAt = CLOSES) =>
  messageFactory().makeCommand<Payload>('AdventVibes.SetEntryRules', {party: 'p1', capacity, closesAt}, {});
const state = (capacity: number | undefined, closesAt: string | undefined = CLOSES): State =>
  ({party: 'p1', capacity, closesAt});

describe('set-entry-rules handle', () => {
  it('first time: no old capacity', () => {
    const r = handle(cmd(30), state(undefined, undefined));
    expect(r.events).toHaveLength(1);
    expect(r.events[0].payload).toEqual({party: 'p1', oldCapacity: undefined, newCapacity: 30, closesAt: CLOSES});
  });

  it('capacity 30, Santa sets 20', () => {
    const r = handle(cmd(20), state(30));
    expect(r.events[0].name).toBe('AdventVibes.EntryRulesSet');
    expect(r.events[0].payload).toEqual({party: 'p1', oldCapacity: 30, newCapacity: 20, closesAt: CLOSES});
  });

  it('capacity 20, Santa sets 40', () => {
    const r = handle(cmd(40), state(20));
    expect(r.events[0].payload).toMatchObject({oldCapacity: 20, newCapacity: 40});
  });

  it('rules changed 30 -> 20 earlier, Santa sets 25: old is the latest (20)', () => {
    const r = handle(cmd(25), state(20));
    expect(r.events[0].payload).toMatchObject({oldCapacity: 20, newCapacity: 25});
  });

  it('only closesAt changes', () => {
    const r = handle(cmd(30, '2026-12-25T20:00:00Z'), state(30));
    expect(r.events[0].payload).toMatchObject({oldCapacity: 30, newCapacity: 30, closesAt: '2026-12-25T20:00:00Z'});
  });

  it('same capacity and same closesAt: no event', () => {
    expect(handle(cmd(30), state(30)).events).toEqual([]);
  });

  it('closesAt in the past is accepted', () => {
    const r = handle(cmd(20, '2020-01-01T00:00:00Z'), state(30));
    expect(r.events).toHaveLength(1);
  });

  it('capacity 0 is rejected', () => {
    expect(() => handle(cmd(0), state(30))).toThrow('capacity-must-be-at-least-1');
  });

  it('party not started is rejected', () => {
    expect(() => handle(cmd(20), {party: undefined, capacity: undefined, closesAt: undefined}))
      .toThrow('party-not-started');
  });
});
