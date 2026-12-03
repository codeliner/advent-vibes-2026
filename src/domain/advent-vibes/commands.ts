import {CommandRegistry} from "@lib/types/command-registry";
import prepareKnock from "./commands/knock/prepare";
import handleKnock from "./commands/knock/handle";
import prepareStartParty from "./commands/start-party/prepare";
import handleStartParty from "./commands/start-party/handle";
import prepareCountMeIn from "./commands/count-me-in/prepare";
import handleCountMeIn from "./commands/count-me-in/handle";
import prepareChangeMyMind from "./commands/change-my-mind/prepare";
import handleChangeMyMind from "./commands/change-my-mind/handle";
import prepareSetEntryRules from "./commands/set-entry-rules/prepare";
import handleSetEntryRules from "./commands/set-entry-rules/handle";

export const commands: CommandRegistry = {
  // Register commands here
  "AdventVibes.Knock": {
    prepare: prepareKnock,
    exec: handleKnock
  },
  "AdventVibes.StartParty": {
    prepare: prepareStartParty,
    exec: handleStartParty
  },
  "AdventVibes.CountMeIn": {
    prepare: prepareCountMeIn,
    exec: handleCountMeIn
  },
  "AdventVibes.ChangeMyMind": {
    prepare: prepareChangeMyMind,
    exec: handleChangeMyMind
  },
  "AdventVibes.SetEntryRules": {
    prepare: prepareSetEntryRules,
    exec: handleSetEntryRules
  },
};
