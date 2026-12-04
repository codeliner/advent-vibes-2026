import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {EntryRulesSet} from "./events/entry-rules-set";
import {HandleFn} from "@lib/types/handle-fn";

export default function handle(cmd: Command<Payload>, state: State): ReturnType<HandleFn> {
  if(!state.party) {
    throw new Error('party-not-started');
  }

  if(cmd.payload.capacity < 1) {
    throw new Error('capacity-must-be-at-least-1');
  }

  // Nothing changed: no event. closesAt in the past is accepted.
  if(state.capacity === cmd.payload.capacity && state.closesAt === cmd.payload.closesAt) {
    return {events: []};
  }

  return {
    events: [
      messageFactory().makeNamedEvent<EntryRulesSet>(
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
}
