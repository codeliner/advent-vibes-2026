import {ServiceRegistry} from "@lib/types/service-registry";
import {State} from "./state";
import {GuestSignedOut} from "../../../../commands/change-my-mind/events/guest-signed-out";
import {DocumentStore} from "@lib/document-store/document-store";
import {EqFilter} from "@lib/document-store/filter/EqFilter";
import {AndFilter} from "@lib/document-store/filter/AndFilter";
import {SERVICE_KEY_DOCUMENT_STORE} from "../../../../services";
import {Guest, GUEST_COLLECTION, guestId} from "../../../guest/guest";

export default async function prepare(event: GuestSignedOut, services: ServiceRegistry): Promise<State> {
  const {party, person} = event.payload;
  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);

  const existingGuest = await ds.getDoc<Guest>(GUEST_COLLECTION, guestId(party, person));

  if (!existingGuest) {
    return {};
  }

  // Only a guest who held a slot releases it. Waiting / nolimit guests free nothing
  if (existingGuest.partySlot !== 'taken') {
    return {existingGuest};
  }

  // First waiting guest (earliest firstYesAt) gets the released slot: let the store sort and limit
  const cursor = await ds.findDocs<Guest>(
    GUEST_COLLECTION,
    new AndFilter(
      new EqFilter('party', party),
      new EqFilter('partySlot', 'waiting')
    ),
    0,
    1,
    [{prop: 'firstYesAt', sort: 'asc'}]
  );

  let promotedGuest: Guest | undefined;
  for await (const [, guest] of cursor) {
    promotedGuest = guest;
  }

  return promotedGuest ? {existingGuest, promotedGuest} : {existingGuest};
}
