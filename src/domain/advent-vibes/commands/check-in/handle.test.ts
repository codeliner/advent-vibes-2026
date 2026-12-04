import {describe, it, expect, beforeAll} from 'vitest';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {Command} from '@lib/types/message';
import {Payload} from './payload';
import {State} from './state';
import {GuestCheckedIn} from './events/guest-checked-in';
import handle from './handle';

class FixedClock implements SystemClock {
  now(): Date { return new Date('2026-12-01T18:00:00.000Z'); }
}

let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeAll(() => {
  initializeMessageFactory(new FixedClock(), new CounterUuidGenerator());
});

function makeCmd(party: string, person: string): Command<Payload> {
  return messageFactory().makeCommand<Payload>('AdventVibes.CheckIn', {party, person}, {});
}

describe('handle — Signed up, holds a spot', () => {
  it.each(['taken', 'nolimit'] as const)('records Guest Checked In (slot %s)', (existingSlot) => {
    const state: State = {existingSlot, checkedIn: false};

    const result = handle(makeCmd('p1', 'astrid'), state);

    expect(result.reason).toBeUndefined();
    expect(result.events).toHaveLength(1);
    const event = result.events[0] as GuestCheckedIn;
    expect(event.name).toBe('AdventVibes.GuestCheckedIn');
    expect(event.payload).toEqual({party: 'p1', person: 'astrid'});
  });
});

describe('handle — Never signed up / changed their mind', () => {
  it('rejects with not-in', () => {
    const state: State = {existingSlot: undefined, checkedIn: false};

    expect(() => handle(makeCmd('p1', 'astrid'), state)).toThrow('not-in');
  });
});

describe('handle — Signed up, waiting', () => {
  it('rejects with waitlisted', () => {
    const state: State = {existingSlot: 'waiting', checkedIn: false};

    expect(() => handle(makeCmd('p1', 'paul'), state)).toThrow('waitlisted');
  });
});

describe('handle — Already checked in', () => {
  it('replies ok without a new event', () => {
    const state: State = {existingSlot: 'taken', checkedIn: true};

    const result = handle(makeCmd('p1', 'astrid'), state);

    expect(result.events).toEqual([]);
  });
});

describe('handle — check order', () => {
  it('reports not-in before anything else', () => {
    const state: State = {existingSlot: undefined, checkedIn: true};

    expect(() => handle(makeCmd('p1', 'astrid'), state)).toThrow('not-in');
  });
});
