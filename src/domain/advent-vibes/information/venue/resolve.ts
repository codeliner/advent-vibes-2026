import {Query} from "@lib/types/message";
import {Query as Payload} from "./query";
import {ServiceRegistry} from "@lib/types/service-registry";
import {Venue} from "./venue";
import {DocumentStore} from "@lib/document-store/document-store";
import {SERVICE_KEY_DOCUMENT_STORE} from "../../services";
import {Party, PARTY_COLLECTION} from "../party/party";
import {Guest, GUEST_COLLECTION, guestId} from "../guest/guest";
import {EventStore} from "@lib/event-store/event-store";
import {MatchOperator} from "@lib/event-store/event-matcher";
import {SERVICE_KEY_EVENT_STORE} from "../../services";
import {GuestSignedOut} from "../../commands/change-my-mind/events/guest-signed-out";

const MS_PER_HOUR = 60 * 60 * 1000;

export default async function resolve(query: Query<Payload>, services: ServiceRegistry): Promise<Venue> {
  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);
  const {party, person} = query.payload;

  // Unknown party, no venue set or no revealAt: nothing to reveal
  const partyDoc = await ds.getDoc<Party>(PARTY_COLLECTION, party);
  if (!partyDoc || !partyDoc.venue || !partyDoc.revealAt) {
    return null;
  }

  // The time is the X-Now of the question (query.createdAt), not the wall clock.
  const now = new Date(query.createdAt).getTime();
  const revealAt = new Date(partyDoc.revealAt).getTime();

  // Revealed from revealAt on (inclusive), for everyone holding a spot.
  // Only a person holding a spot (`taken` or `nolimit`) learns the venue.
  // Waiting, abandoned and unknown persons do not. checkedIn does not matter.
  const guest = await ds.getDoc<Guest>(GUEST_COLLECTION, guestId(party, person));
  if (!guest || (guest.partySlot !== 'taken' && guest.partySlot !== 'nolimit')) {
    return null;
  }

  if (now >= revealAt) {
    return partyDoc.venue;
  }

  // Before revealAt only an early bird sees the venue, and only from earlyBirdRule hours before revealAt.
  // No rule (or 0 hours) means no head start.
  const hours = partyDoc.earlyBirdRule;
  if (!hours || now < revealAt - hours * MS_PER_HOUR) {
    return null;
  }

  // Inside the early window: early bird = never changed their mind at this party, not once.
  // The Guest document forgets this on comeback, so the history decides.
  if (await hasChangedMind(services, party, person)) {
    return null;
  }

  return partyDoc.venue;
}

/** True if the person ever signed out of the party, whatever happened afterwards (comeback, waitlist, ...) */
async function hasChangedMind(services: ServiceRegistry, party: string, person: string): Promise<boolean> {
  const es = services.get<EventStore>(SERVICE_KEY_EVENT_STORE);

  // Losing a spot through a capacity reduction records no GuestSignedOut, so it does not count
  const events = await es.load<GuestSignedOut>(
    'advent_vibes_stream',
    {
      '$eventName': {
        evtProp: "name",
        val: 'AdventVibes.GuestSignedOut',
        op: MatchOperator.EQ
      },
      'party': {
        evtProp: "payload",
        val: party,
        op: MatchOperator.EQ
      },
      'person': {
        evtProp: "payload",
        val: person,
        op: MatchOperator.EQ
      }
    },
    undefined,
    1
  );

  for await (const _ of events) {
    return true;
  }
  return false;
}
