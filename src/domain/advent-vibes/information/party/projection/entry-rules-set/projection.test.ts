import {describe, it, expect, beforeAll} from 'vitest';
import {initializeMessageFactory, messageFactory} from '@lib/message-factory/message-factory';
import {SystemClock} from '@lib/system-clock/system-clock';
import {UuidGenerator} from '@lib/uuid-generator/uuid-generator';
import {isUpdateDocumentTask, SessionTask, UpdateDocumentTask} from '@lib/multi-model-store/session';
import {EntryRulesSet} from '../../../../commands/set-entry-rules/events/entry-rules-set';
import {PARTY_COLLECTION} from '../../party';
import prepare from './prepare';
import apply from './apply';

class FixedClock implements SystemClock {
  now(): Date { return new Date('2026-12-01T18:00:00.000Z'); }
}
let counter = 0;
class CounterUuidGenerator implements UuidGenerator {
  generate(): string { return `test-uuid-${++counter}`; }
}

beforeAll(() => initializeMessageFactory(new FixedClock(), new CounterUuidGenerator()));

const rulesSet = (oldCapacity: number | undefined, newCapacity: number, closesAt: string) =>
  messageFactory().makeNamedEvent<EntryRulesSet>(
    'AdventVibes.EntryRulesSet', {party: 'p1', oldCapacity, newCapacity, closesAt}, {});

async function project(event: EntryRulesSet): Promise<UpdateDocumentTask> {
  const tasks: SessionTask[] = apply(event, await prepare(event, {} as any));
  expect(tasks).toHaveLength(1);
  expect(isUpdateDocumentTask(tasks[0])).toBe(true);
  return tasks[0] as UpdateDocumentTask;
}

describe('Party projection on EntryRulesSet', () => {
  it.each([
    ['capacity 30, Santa sets 20', 30, 20],
    ['capacity 20, Santa sets 40', 20, 40],
    ['rules changed twice, latest 25 wins', 20, 25],
    ['first rules (no oldCapacity)', undefined, 30],
  ])('%s: party capacity is newCapacity', async (_t, oldC, newC) => {
    const t = await project(rulesSet(oldC, newC, '2026-12-24T20:00:00Z'));
    expect(t.collectionName).toBe(PARTY_COLLECTION);
    expect(t.docId).toBe('p1');
    expect(t.doc).toEqual({capacity: newC, closesAt: '2026-12-24T20:00:00Z'});
  });

  it('only closesAt changes: capacity stays, new closesAt', async () => {
    const t = await project(rulesSet(30, 30, '2026-12-25T20:00:00Z'));
    expect(t.doc).toEqual({capacity: 30, closesAt: '2026-12-25T20:00:00Z'});
  });

  it('name and oldCapacity are never written (partial update)', async () => {
    const t = await project(rulesSet(30, 20, '2026-12-24T20:00:00Z'));
    expect(t.doc).not.toHaveProperty('name');
    expect(t.doc).not.toHaveProperty('oldCapacity');
  });

  it('closesAt in the past is shown as is', async () => {
    const t = await project(rulesSet(30, 20, '2020-01-01T00:00:00Z'));
    expect(t.doc).toMatchObject({closesAt: '2020-01-01T00:00:00Z'});
  });
});
