import {EventRegistry} from "@lib/types/event-registry";

import preparePartyPartyStarted from "./information/party/projection/party-started/prepare";
import applyPartyPartyStarted from "./information/party/projection/party-started/apply";

export const events: EventRegistry = {
  "AdventVibes.PartyStarted": {
    apply: [
      {
        information: "AdventVibes.Party",
        inline: true,
        addsTodoJob: false,
        prepare: preparePartyPartyStarted,
        exec: applyPartyPartyStarted
      }
    ],
    automate: []
  },
  "AdventVibes.SantaKnocked": {
    apply: [],
    automate: []
  }
};