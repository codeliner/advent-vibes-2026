import {Query} from "@lib/types/message";
import {Query as Payload} from "./query";
import {ServiceRegistry} from "@lib/types/service-registry";
import {Waitlist} from "./waitlist";
import {DocumentStore} from "@lib/document-store/document-store";
import {SERVICE_KEY_DOCUMENT_STORE} from "../../services";
import {AndFilter} from "@lib/document-store/filter/AndFilter";
import {EqFilter} from "@lib/document-store/filter/EqFilter";
import {asyncIteratorToArray} from "@lib/helpers/async-iterator-to-array";
import {asyncMap} from "@lib/helpers/async-map";
import {Guest, GUEST_COLLECTION} from "../guest/guest";

export default async function resolve(query: Query<Payload>, services: ServiceRegistry): Promise<Waitlist> {
  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);

  // Guests of the party whose partySlot is `waiting`, in line order:
  // ascending by firstYesAt (a guest who came back keeps their first place).
  const cursor = await ds.findDocs<Guest>(
    GUEST_COLLECTION,
    new AndFilter(
      new EqFilter('party', query.payload.party),
      new EqFilter('partySlot', 'waiting')
    ),
    undefined,
    undefined,
    [{prop: 'firstYesAt', sort: 'asc'}]
  );

  return asyncIteratorToArray(asyncMap(cursor, ([id, guest]) => guest.name));
}
