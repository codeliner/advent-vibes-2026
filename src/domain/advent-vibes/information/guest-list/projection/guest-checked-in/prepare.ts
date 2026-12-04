import {ServiceRegistry} from "@lib/types/service-registry";
import {State} from "./state";
import {GuestCheckedIn} from "../../../../commands/check-in/events/guest-checked-in";

export default async function prepare(event: GuestCheckedIn, services: ServiceRegistry): Promise<State> {
  // Load additional information needed for apply(), e.g. the currently stored information
  return {};
}
