import {EventRegistry} from "@lib/types/event-registry";

import preparePartyPartyStarted from "./information/party/projection/party-started/prepare";
import prepareWhoIsInGuestSignedIn from "./information/who-is-in/projection/guest-signed-in/prepare";
import applyPartyPartyStarted from "./information/party/projection/party-started/apply";
import applyWhoIsInGuestSignedIn from "./information/who-is-in/projection/guest-signed-in/apply";

export const events: EventRegistry = {
  "AdventVibes.GuestSignedIn": {
    apply: [
      {
        information: "AdventVibes.WhoIsIn",
        inline: true,
        addsTodoJob: false,
        prepare: prepareWhoIsInGuestSignedIn,
        exec: applyWhoIsInGuestSignedIn
      }
    ],
    automate: []
  },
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