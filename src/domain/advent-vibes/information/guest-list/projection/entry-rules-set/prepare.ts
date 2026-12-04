import {ServiceRegistry} from "@lib/types/service-registry";
import {SignedInGuest, State} from "./state";
import {EntryRulesSet} from "../../../../commands/set-entry-rules/events/entry-rules-set";
import {EventStore} from "@lib/event-store/event-store";
import {MatchOperator} from "@lib/event-store/event-matcher";
import {SERVICE_KEY_EVENT_STORE} from "../../../../services";
import {GuestSignedIn} from "../../../../commands/count-me-in/events/guest-signed-in";
import {GuestSignedOut} from "../../../../commands/change-my-mind/events/guest-signed-out";
import {DocumentStore} from "@lib/document-store/document-store";
import {AndFilter} from "@lib/document-store/filter/AndFilter";
import {EqFilter} from "@lib/document-store/filter/EqFilter";
import {SERVICE_KEY_DOCUMENT_STORE} from "../../../../services";
import {Guest, GUEST_COLLECTION, PartySlot} from "../../../guest/guest";

export default async function prepare(event: EntryRulesSet, services: ServiceRegistry): Promise<State> {
  // Changed rules: the stored guest list is the source of truth, not the event history
  if (event.payload.oldCapacity !== undefined) {
    return prepareChangedRules(event, event.payload.oldCapacity, services);
  }

  const es = services.get<EventStore>(SERVICE_KEY_EVENT_STORE);

  const events = await es.load<GuestSignedIn | GuestSignedOut>(
    'advent_vibes_stream',
    {
      'party': {
        evtProp: "payload",
        val: event.payload.party,
        op: MatchOperator.EQ
      }
    }
  );

  const guests = new Map<string, SignedInGuest>();

  for await (const e of events) {
    if (e.name === 'AdventVibes.GuestSignedIn') {
      const existing = guests.get(e.payload.person);
      // firstYesAt is kept from the first sign-in, a comeback only reverts a sign-out
      guests.set(e.payload.person, {
        person: e.payload.person,
        firstYesAt: existing?.firstYesAt ?? e.createdAt,
        signedOut: false,
      });
    } else if (e.name === 'AdventVibes.GuestSignedOut') {
      const existing = guests.get(e.payload.person);
      if (existing) {
        guests.set(e.payload.person, {...existing, signedOut: true});
      }
    }
  }

  return {
    guests: [...guests.values()].sort((a, b) => a.firstYesAt.localeCompare(b.firstYesAt)),
    guestsToWait: [],
    guestsToPromote: [],
  };
}

async function findPersons(
  ds: DocumentStore,
  party: string,
  partySlot: PartySlot,
  sort: 'asc' | 'desc',
  limit: number,
  onlyNotCheckedIn = false
): Promise<string[]> {
  if (limit <= 0) {
    return [];
  }

  const base = new AndFilter(new EqFilter('party', party), new EqFilter('partySlot', partySlot));
  const filter = onlyNotCheckedIn ? new AndFilter(base, new EqFilter('checkedIn', false)) : base;

  // The store sorts and limits
  const cursor = await ds.findDocs<Guest>(
    GUEST_COLLECTION,
    filter,
    0,
    limit,
    [{prop: 'firstYesAt', sort}]
  );

  const persons: string[] = [];
  for await (const [, guest] of cursor) {
    persons.push(guest.name);
  }
  return persons;
}

async function prepareChangedRules(event: EntryRulesSet, oldCapacity: number, services: ServiceRegistry): Promise<State> {
  const {party, newCapacity} = event.payload;
  const none: State = {guests: [], guestsToWait: [], guestsToPromote: []};

  // Only closesAt changed: slots stay as they are
  if (newCapacity === oldCapacity) {
    return none;
  }

  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);
  const taken = await ds.countDocs(
    GUEST_COLLECTION,
    new AndFilter(new EqFilter('party', party), new EqFilter('partySlot', 'taken'))
  );

  if (newCapacity < oldCapacity) {
    // Latest sign-ins lose their slot first. Checked-in guests keep it, even if taken then exceeds capacity
    const guestsToWait = await findPersons(ds, party, 'taken', 'desc', taken - newCapacity, true);
    return {...none, guestsToWait};
  }

  // Free slots go to the waiting guests who signed in first
  const guestsToPromote = await findPersons(ds, party, 'waiting', 'asc', newCapacity - taken);
  return {...none, guestsToPromote};
}
