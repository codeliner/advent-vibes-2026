import {Query} from "@lib/types/message";
import {Query as Payload} from "./query";
import {ServiceRegistry} from "@lib/types/service-registry";
import {HowManyIn} from "./how-many-in";
import {DocumentStore} from "@lib/document-store/document-store";
import {SERVICE_KEY_DOCUMENT_STORE} from "../../services";
import {AndFilter} from "@lib/document-store/filter/AndFilter";
import {EqFilter} from "@lib/document-store/filter/EqFilter";
import {AnyOfFilter} from "@lib/document-store/filter/AnyOfFilter";
import {GUEST_COLLECTION} from "../guest/guest";

export default async function resolve(query: Query<Payload>, services: ServiceRegistry): Promise<HowManyIn> {
  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);

  // Signed up right now: partySlot is `taken`, `nolimit` or `waiting`. Waiting guests count like guests with a spot.
  // Abandoned guests are not counted; checkedIn does not matter. One document per guest, so a returning guest counts once.
  return ds.countDocs(
    GUEST_COLLECTION,
    new AndFilter(
      new EqFilter('party', query.payload.party),
      new AnyOfFilter('partySlot', ['taken', 'nolimit', 'waiting'])
    )
  );
}
