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
  // Track the current slot for every guest so sign-outs can free taken slots correctly
  const guestSlots = new Map<string, PartySlot>();

  for await (const e of events) {
    if (e.name === 'AdventVibes.PartyStarted') {
      partyId = e.payload.party;
    } else if (e.name === 'AdventVibes.EntryRulesSet') {
      capacity = e.payload.newCapacity;
    } else if (e.name === 'AdventVibes.GuestSignedIn') {
      // Legacy events have no partySlot -> default to "nolimit"
      guestSlots.set(e.payload.person, e.payload.partySlot ?? DEFAULT_PARTY_SLOT);
    } else if (e.name === 'AdventVibes.GuestSignedOut') {
      guestSlots.delete(e.payload.person);
    }
  }

  let takenSlots = 0;
  for (const slot of guestSlots.values()) {
    if (slot === 'taken') takenSlots++;
  }

  return {
    party: partyId,
    capacity,
    takenSlots,
    existingSlot: guestSlots.get(cmd.payload.person),
  };
}
