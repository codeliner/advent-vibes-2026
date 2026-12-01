import {Event} from "@lib/types/message";
import {ServiceRegistry} from "@lib/types/service-registry";
import {State} from "./state";
import {GuestSignedOut} from "../../../../commands/change-my-mind/events/guest-signed-out";

export default async function prepare(event: Event<GuestSignedOut>, services: ServiceRegistry): Promise<State> {
  // Load additional information needed for apply(), e.g. the currently stored information
  return {};
}
