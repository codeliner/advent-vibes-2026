import {Query} from "@lib/types/message";
import {Query as Payload} from "./query";
import {ServiceRegistry} from "@lib/types/service-registry";
import {SpotsLeft} from "./spots-left";
import {DocumentStore} from "@lib/document-store/document-store";
import {SERVICE_KEY_DOCUMENT_STORE} from "../../services";
import {AndFilter} from "@lib/document-store/filter/AndFilter";
import {EqFilter} from "@lib/document-store/filter/EqFilter";
import {Guest, GUEST_COLLECTION} from "../guest/guest";
import {Party, PARTY_COLLECTION} from "../party/party";

export default async function resolve(query: Query<Payload>, services: ServiceRegistry): Promise<SpotsLeft> {
  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);
  const {party} = query.payload;

  // Unknown party or no capacity set: no limit, so nothing to count down from
  const partyDoc = await ds.getDoc<Party>(PARTY_COLLECTION, party);
  if (!partyDoc || partyDoc.capacity === undefined || partyDoc.capacity === null) {
    return null;
  }

  // Capacity minus guests holding a spot (`taken`). Waiting and abandoned guests use no spot, checkedIn does not matter.
  const taken = await ds.countDocs(
    GUEST_COLLECTION,
    new AndFilter(
      new EqFilter('party', party),
      new EqFilter('partySlot', 'taken')
    )
  );

  // Never below 0, even with inconsistent data
  return Math.max(0, partyDoc.capacity - taken);
}
