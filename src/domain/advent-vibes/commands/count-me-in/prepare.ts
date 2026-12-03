import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {ServiceRegistry} from "@lib/types/service-registry";
import {PartyStarted} from "../start-party/events/party-started";
import {EventStore} from "@lib/event-store/event-store";
import {SERVICE_KEY_EVENT_STORE} from "../../services";
import {DEFAULT_PARTY_SLOT, GuestSignedIn, PartySlot} from "./events/guest-signed-in";
import {GuestSignedOut} from "../change-my-mind/events/guest-signed-out";
import {EntryRulesSet} from "../set-entry-rules/events/entry-rules-set";
import {MatchOperator} from "@lib/event-store/event-matcher";

/** A guest who signed out stays known (firstYesAt is kept) but holds no slot */
type ReplayedSlot = PartySlot | 'abandoned';

type ReplayedGuest = {
  firstYesAt: string;
  slot: ReplayedSlot;
};

export default async function prepare(cmd: Command<Payload>, services: ServiceRegistry): Promise<State> {
  const es = services.get<EventStore>(SERVICE_KEY_EVENT_STORE);

  const events = await es.load<PartyStarted | EntryRulesSet | GuestSignedIn | GuestSignedOut>(
    'advent_vibes_stream',
    {
      'party': {
        evtProp: "payload",
        val: cmd.payload.party,
        op: MatchOperator.EQ
      }
    }
  );

  let partyId: string | undefined;
  let capacity: number | null = null;
  // Mirrors the Guest projection: insertion order = order of first sign-in
  const guests = new Map<string, ReplayedGuest>();

  for await (const e of events) {
    if (e.name === 'AdventVibes.PartyStarted') {
      partyId = e.payload.party;
    } else if (e.name === 'AdventVibes.EntryRulesSet') {
      capacity = e.payload.newCapacity;
      // First rules for a party that had none: slots are (re)assigned by firstYesAt, same as the Guest projection
      if (e.payload.oldCapacity === undefined) {
        assignInitialSlots(guests, e.payload.newCapacity);
      }
    } else if (e.name === 'AdventVibes.GuestSignedIn') {
      const existing = guests.get(e.payload.person);
      guests.set(e.payload.person, {
        // A comeback keeps the original firstYesAt
        firstYesAt: existing?.firstYesAt ?? e.createdAt,
        // Legacy events have no partySlot -> default to "nolimit"
        slot: e.payload.partySlot ?? DEFAULT_PARTY_SLOT,
      });
    } else if (e.name === 'AdventVibes.GuestSignedOut') {
      const guest = guests.get(e.payload.person);
      if (!guest) continue;

      // Only a guest who held a slot releases it. The released slot goes to the first guest on the waitlist
      if (guest.slot === 'taken') {
        promoteFirstWaitingGuest(guests);
      }
      guests.set(e.payload.person, {...guest, slot: 'abandoned'});
    }
  }

  let takenSlots = 0;
  for (const guest of guests.values()) {
    if (guest.slot === 'taken') takenSlots++;
  }

  const own = guests.get(cmd.payload.person);

  return {
    party: partyId,
    capacity,
    takenSlots,
    // Abandoned = signed out = not on the list (anymore)
    existingSlot: own && own.slot !== 'abandoned' ? own.slot : undefined,
  };
}

function byFirstYesAt(a: ReplayedGuest, b: ReplayedGuest): number {
  return a.firstYesAt.localeCompare(b.firstYesAt);
}

function promoteFirstWaitingGuest(guests: Map<string, ReplayedGuest>): void {
  // Array.sort is stable: equal firstYesAt keeps insertion order
  const [first] = [...guests.values()].filter(g => g.slot === 'waiting').sort(byFirstYesAt);
  if (first) {
    first.slot = 'taken';
  }
}

function assignInitialSlots(guests: Map<string, ReplayedGuest>, capacity: number): void {
  let spotsLeft = capacity;
  for (const guest of [...guests.values()].sort(byFirstYesAt)) {
    if (guest.slot === 'abandoned') continue;
    if (spotsLeft > 0) {
      spotsLeft--;
      guest.slot = 'taken';
    } else {
      guest.slot = 'waiting';
    }
  }
}
