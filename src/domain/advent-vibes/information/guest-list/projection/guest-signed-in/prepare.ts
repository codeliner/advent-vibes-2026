import {ServiceRegistry} from "@lib/types/service-registry";
import {State} from "./state";
import {GuestSignedIn} from "../../../../commands/count-me-in/events/guest-signed-in";
import {DocumentStore} from "@lib/document-store/document-store";
import {SERVICE_KEY_DOCUMENT_STORE} from "../../../../services";
import {Guest, GUEST_COLLECTION, guestId} from "../../../guest/guest";

export default async function prepare(event: GuestSignedIn, services: ServiceRegistry): Promise<State> {
  // Needed to tell a new guest from someone who changed their mind and came back (firstYesAt must survive)
  const ds = services.get<DocumentStore>(SERVICE_KEY_DOCUMENT_STORE);
  const existingGuest = await ds.getDoc<Guest>(GUEST_COLLECTION, guestId(event.payload.party, event.payload.person));

  return existingGuest ? {existingGuest} : {};
}
