import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {DEFAULT_PARTY_SLOT, GuestSignedIn} from "../../../../commands/count-me-in/events/guest-signed-in";
import {upsertDocument} from "@lib/multi-model-store/task-factories";
import {Guest, GUEST_COLLECTION, guestId} from "../../../guest/guest";

export default function apply(event: GuestSignedIn, state: State): SessionTask[] {
  const {party, person} = event.payload;
  // Events recorded before entry rules existed have no partySlot
  const partySlot = event.payload.partySlot ?? DEFAULT_PARTY_SLOT;

  // Known guest (changed their mind and came back): only partySlot changes, firstYesAt and check-in status are kept
  // New guest: the first sign-in becomes firstYesAt
  const guest: Guest = state.existingGuest
    ? {...state.existingGuest, partySlot}
    : {name: person, party, firstYesAt: event.createdAt, partySlot, checkedIn: false};

  return [upsertDocument<Guest>(GUEST_COLLECTION, guestId(party, person), guest)];
}
