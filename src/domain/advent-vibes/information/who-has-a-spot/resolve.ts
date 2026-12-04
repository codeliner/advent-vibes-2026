import {Query} from "@lib/types/message";
import {Query as Payload} from "./query";
import {ServiceRegistry} from "@lib/types/service-registry";
import {WhoHasASpot} from "./who-has-a-spot";
import {DocumentStore} from "@lib/document-store/document-store";
import {SERVICE_KEY_DOCUMENT_STORE} from "../../services";
import {AndFilter} from "@lib/document-store/filter/AndFilter";
import {EqFilter} from "@lib/document-store/filter/EqFilter";
import {AnyOfFilter} from "@lib/document-store/filter/AnyOfFilter";
import {asyncIteratorToArray} from "@lib/helpers/async-iterator-to-array";
import {asyncMap} from "@lib/helpers/async-map";
import {Guest, GUEST_COLLECTION} from "../guest/guest";

export default async function resolve(query: Query<Payload>, services: ServiceRegistry): Promise<WhoHasASpot> {
  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);

  // Guests of the party who currently hold a spot: partySlot is `taken` or `nolimit`.
  // Waiting and abandoned guests are not listed; checkedIn does not matter.
  const cursor = await ds.findDocs<Guest>(
    GUEST_COLLECTION,
    new AndFilter(
      new EqFilter('party', query.payload.party),
      new AnyOfFilter('partySlot', ['taken', 'nolimit'])
    )
  );

  return asyncIteratorToArray(asyncMap(cursor, ([id, guest]) => guest.name));
}
