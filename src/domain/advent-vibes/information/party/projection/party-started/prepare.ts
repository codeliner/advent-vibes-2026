import {ServiceRegistry} from "@lib/types/service-registry";
import {State} from "./state";
import {PartyStarted} from "../../../../commands/start-party/events/party-started";

export default async function prepare(event: PartyStarted, services: ServiceRegistry): Promise<State> {
  // Load additional information needed for apply(), e.g. the currently stored information
  return {};
}
