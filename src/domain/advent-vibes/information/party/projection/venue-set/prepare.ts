import {ServiceRegistry} from "@lib/types/service-registry";
import {State} from "./state";
import {VenueSet} from "../../../../commands/set-venue/events/venue-set";

export default async function prepare(event: VenueSet, services: ServiceRegistry): Promise<State> {
  // The event payload contains all needed information (party, venue, revealAt)
  return {};
}
