import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {VenueSet} from "./events/venue-set";
import {HandleFn} from "@lib/types/handle-fn";

export default function handle(cmd: Command<Payload>, state: State): ReturnType<HandleFn> {
  if(!state.party) {
    throw new Error('party-not-started');
  }

  // Locked once the stored reveal time has been reached. The revealAt of the new call plays no role.
  // cmd.createdAt is Santa's X-Now, not the wall clock.
  if(state.revealAt !== undefined && new Date(cmd.createdAt).getTime() >= new Date(state.revealAt).getTime()) {
    throw new Error('revealed');
  }

  // Nothing changed: no event
  if(state.venue === cmd.payload.venue && state.revealAt === cmd.payload.revealAt) {
    return {events: []};
  }

  return {
    events: [
      messageFactory().makeNamedEvent<VenueSet>(
        "AdventVibes.VenueSet",
        {
          party: state.party,
          venue: cmd.payload.venue,
          revealAt: cmd.payload.revealAt,
        },
        cmd.meta
      )
    ]
  }
}
