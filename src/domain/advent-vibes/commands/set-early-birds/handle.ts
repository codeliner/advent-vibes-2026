import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {messageFactory} from "@lib/message-factory/message-factory";
import {EarlyBirdsRuleSet} from "./events/early-birds-rule-set";
import {HandleFn} from "@lib/types/handle-fn";

export default function handle(cmd: Command<Payload>, state: State): ReturnType<HandleFn> {
  if(!state.party) {
    throw new Error('party-not-started');
  }

  // 0 is valid: no head start, the way to switch early birds off. Fractions are fine.
  const {hours} = cmd.payload;
  if(typeof hours !== 'number' || !Number.isFinite(hours) || hours < 0) {
    throw new Error('invalid-hours');
  }

  // Nothing changed: no event
  if(state.hours === hours) {
    return {events: []};
  }

  // Neither venue nor revealAt lock this rule, so no further checks
  return {
    events: [
      messageFactory().makeNamedEvent<EarlyBirdsRuleSet>(
        "AdventVibes.EarlyBirdsRuleSet",
        {party: state.party, hours},
        cmd.meta
      )
    ]
  }
}
