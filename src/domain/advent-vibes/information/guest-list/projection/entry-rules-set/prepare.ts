import {ServiceRegistry} from "@lib/types/service-registry";
import {SignedInGuest, State} from "./state";
import {EntryRulesSet} from "../../../../commands/set-entry-rules/events/entry-rules-set";
import {EventStore} from "@lib/event-store/event-store";
import {MatchOperator} from "@lib/event-store/event-matcher";
import {SERVICE_KEY_EVENT_STORE} from "../../../../services";
import {GuestSignedIn} from "../../../../commands/count-me-in/events/guest-signed-in";
import {GuestSignedOut} from "../../../../commands/change-my-mind/events/guest-signed-out";

export default async function prepare(event: EntryRulesSet, services: ServiceRegistry): Promise<State> {
  // Only the first time entry rules are set, the guest list is built from the sign-ins that happened so far
  if (event.payload.oldCapacity !== undefined) {
    return {guests: []};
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
  };
}
