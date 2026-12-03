import {State} from "./state";
import {SessionTask} from "@lib/multi-model-store/session";
import {EntryRulesSet} from "../../../../commands/set-entry-rules/events/entry-rules-set";

export default function apply(event: EntryRulesSet, state: State): SessionTask[] {
  // Return one or more tasks to modify information
  return [];
}
