import {ServiceRegistry} from "@lib/types/service-registry";
import {State} from "./state";
import {EarlyBirdsRuleSet} from "../../../../commands/set-early-birds/events/early-birds-rule-set";

export default async function prepare(event: EarlyBirdsRuleSet, services: ServiceRegistry): Promise<State> {
  // The event payload contains all needed information (party, hours)
  return {};
}
