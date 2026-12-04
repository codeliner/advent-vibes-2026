import {Query} from "@lib/types/message";
import {Query as Payload} from "./query";
import {ServiceRegistry} from "@lib/types/service-registry";
import {Venue} from "./venue";
import {DocumentStore} from "@lib/document-store/document-store";
import {SERVICE_KEY_DOCUMENT_STORE} from "../../services";
import {Party, PARTY_COLLECTION} from "../party/party";
import {Guest, GUEST_COLLECTION, guestId} from "../guest/guest";

export default async function resolve(query: Query<Payload>, services: ServiceRegistry): Promise<Venue> {
  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);
  const {party, person} = query.payload;

  // Unknown party, no venue set or no revealAt: nothing to reveal
  const partyDoc = await ds.getDoc<Party>(PARTY_COLLECTION, party);
  if (!partyDoc || !partyDoc.venue || !partyDoc.revealAt) {
    return null;
  }

  // The time is the X-Now of the question (query.createdAt), not the wall clock.
  // Revealed from revealAt on (inclusive).
  if (new Date(query.createdAt).getTime() < new Date(partyDoc.revealAt).getTime()) {
    return null;
  }

  // Only a person holding a spot (`taken` or `nolimit`) learns the venue.
  // Waiting, abandoned and unknown persons do not. checkedIn does not matter.
  const guest = await ds.getDoc<Guest>(GUEST_COLLECTION, guestId(party, person));
  if (!guest || (guest.partySlot !== 'taken' && guest.partySlot !== 'nolimit')) {
    return null;
  }

  return partyDoc.venue;
}
