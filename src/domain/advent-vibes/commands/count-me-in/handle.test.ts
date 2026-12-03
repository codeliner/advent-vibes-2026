import {describe, it, expect, beforeAll} from 'vitest';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {Command} from '@lib/types/message';
import {Payload} from './payload';
import {State} from './state';
import {GuestSignedIn} from './events/guest-signed-in';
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
  return messageFactory().makeCommand<Payload>('AdventVibes.CountMeIn', {party, person}, {});
}

describe('handle — Count Me In on Party without fixed capacity', () => {
  it('signs in with partySlot=nolimit', () => {
    const state: State = {party: 'p1', capacity: null, takenSlots: 0, existingSlot: undefined};

    const result = handle(makeCmd('p1', 'astrid'), state);

    expect(result.reason).toBeUndefined();
    expect(result.events).toHaveLength(1);
    const event = result.events[0] as GuestSignedIn;
    expect(event.name).toBe('AdventVibes.GuestSignedIn');
    expect(event.payload).toEqual({party: 'p1', person: 'astrid', partySlot: 'nolimit'});
  });
});

describe('handle — Party Slot Taken', () => {
  it('signs in with partySlot=taken when a seat is available', () => {
    const state: State = {party: 'p1', capacity: 2, takenSlots: 0, existingSlot: undefined};

    const result = handle(makeCmd('p1', 'astrid'), state);

    expect(result.reason).toBeUndefined();
    expect(result.events).toHaveLength(1);
    const event = result.events[0] as GuestSignedIn;
    expect(event.name).toBe('AdventVibes.GuestSignedIn');
    expect(event.payload).toEqual({party: 'p1', person: 'astrid', partySlot: 'taken'});
  });

  it('takes the last remaining seat', () => {
    const state: State = {party: 'p1', capacity: 2, takenSlots: 1, existingSlot: undefined};

    const result = handle(makeCmd('p1', 'bernd'), state);

    expect((result.events[0] as GuestSignedIn).payload.partySlot).toBe('taken');
  });
});

describe('handle — Party Slot not available', () => {
  it('signs in with partySlot=waiting and reason=waitlisted', () => {
    const state: State = {party: 'p1', capacity: 2, takenSlots: 2, existingSlot: undefined};

    const result = handle(makeCmd('p1', 'paul'), state);

    expect(result.reason).toBe('waitlisted');
    expect(result.events).toHaveLength(1);
    const event = result.events[0] as GuestSignedIn;
    expect(event.name).toBe('AdventVibes.GuestSignedIn');
    expect(event.payload).toEqual({party: 'p1', person: 'paul', partySlot: 'waiting'});
  });
});

describe('handle — Already on the Guest/Wait List', () => {
  it.each(['taken', 'waiting', 'nolimit'] as const)('returns reason=already and no events (existing slot %s)', (existingSlot) => {
    const state: State = {party: 'p1', capacity: 2, takenSlots: 2, existingSlot};

    const result = handle(makeCmd('p1', 'astrid'), state);

    expect(result.reason).toBe('already');
    expect(result.events).toEqual([]);
  });
});

describe('handle — No party', () => {
  it('rejects with party-not-started', () => {
    const state: State = {party: undefined, capacity: null, takenSlots: 0, existingSlot: undefined};

    expect(() => handle(makeCmd('p1', 'astrid'), state)).toThrow('party-not-started');
  });
});

// ---------------------------------------------------------------------------
// Guest comes back (signed out earlier). prepare reports existingSlot=undefined
// for them, so they are decided like a new sign-in.
// ---------------------------------------------------------------------------

describe('handle — Guest comes back, party without entry rules', () => {
  it('signs in with partySlot=nolimit', () => {
    const state: State = {party: 'p1', capacity: null, takenSlots: 0, existingSlot: undefined};

    const result = handle(makeCmd('p1', 'astrid'), state);

    expect(result.reason).toBeUndefined();
    expect((result.events[0] as GuestSignedIn).payload).toEqual({party: 'p1', person: 'astrid', partySlot: 'nolimit'});
  });
});

describe('handle — Guest comes back, her slot is still available', () => {
  it('signs in with partySlot=taken', () => {
    const state: State = {party: 'p1', capacity: 2, takenSlots: 1, existingSlot: undefined};

    const result = handle(makeCmd('p1', 'astrid'), state);

    expect(result.reason).toBeUndefined();
    expect((result.events[0] as GuestSignedIn).payload).toEqual({party: 'p1', person: 'astrid', partySlot: 'taken'});
  });
});

describe('handle — Guest comes back, her slot went to the waitlist', () => {
  it('signs in with partySlot=waiting and reason=waitlisted', () => {
    const state: State = {party: 'p1', capacity: 2, takenSlots: 2, existingSlot: undefined};

    const result = handle(makeCmd('p1', 'astrid'), state);

    expect(result.reason).toBe('waitlisted');
    expect((result.events[0] as GuestSignedIn).payload).toEqual({party: 'p1', person: 'astrid', partySlot: 'waiting'});
  });
});

describe('handle — Waitlisted guest signed out and comes back, still no slot', () => {
  it('signs in with partySlot=waiting and reason=waitlisted', () => {
    const state: State = {party: 'p1', capacity: 1, takenSlots: 1, existingSlot: undefined};

    const result = handle(makeCmd('p1', 'bernd'), state);

    expect(result.reason).toBe('waitlisted');
    expect((result.events[0] as GuestSignedIn).payload).toEqual({party: 'p1', person: 'bernd', partySlot: 'waiting'});
  });
});
