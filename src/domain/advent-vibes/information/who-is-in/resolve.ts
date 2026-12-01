import {Query} from "@lib/types/message";
import {Query as Payload} from "./query";
import {ServiceRegistry} from "@lib/types/service-registry";
import {WHO_IS_IN_COLLECTION, WhoIsIn} from "./who-is-in";
import {DocumentStore} from "@lib/document-store/document-store";
import {SERVICE_KEY_DOCUMENT_STORE} from "../../services";
import {EqFilter} from "@lib/document-store/filter/EqFilter";
import {asyncIteratorToArray} from "@lib/helpers/async-iterator-to-array";
import {asyncMap} from "@lib/helpers/async-map";

export default async function resolve(query: Query<Payload>, services: ServiceRegistry): Promise<WhoIsIn> {
  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);

  const cursor = await ds.findDocs<{party: string, person: string}>(
    WHO_IS_IN_COLLECTION,
    new EqFilter('party', query.payload.party)
  )

  return asyncIteratorToArray(asyncMap(cursor, ([id, doc]) => doc.person));
}
