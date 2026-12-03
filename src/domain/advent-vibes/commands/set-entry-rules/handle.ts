import {Command, Event} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {EntryRulesSet} from "./events/entry-rules-set";

export default function handle(cmd: Command<Payload>, state: State): Event[] {
  if(!state.party) {
    throw new Error('party-not-started');
  }

  return [
    messageFactory().makeEvent<EntryRulesSet>(
      "AdventVibes.EntryRulesSet",
      {
        party: state.party,
        oldCapacity: state.capacity,
        newCapacity: cmd.payload.capacity,
        closesAt: cmd.payload.closesAt,
      },
      cmd.meta
    )
  ]
}
