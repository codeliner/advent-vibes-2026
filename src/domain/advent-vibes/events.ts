import {EventRegistry} from "@lib/types/event-registry";

import preparePartyEntryRulesSet from "./information/party/projection/entry-rules-set/prepare";
import prepareGuestListEntryRulesSet from "./information/guest-list/projection/entry-rules-set/prepare";
import prepareGuestListGuestCheckedIn from "./information/guest-list/projection/guest-checked-in/prepare";
import prepareWhoIsInGuestSignedIn from "./information/who-is-in/projection/guest-signed-in/prepare";
import prepareGuestListGuestSignedIn from "./information/guest-list/projection/guest-signed-in/prepare";
import prepareWhoIsInGuestSignedOut from "./information/who-is-in/projection/guest-signed-out/prepare";
import prepareGuestListGuestSignedOut from "./information/guest-list/projection/guest-signed-out/prepare";
import preparePartyPartyStarted from "./information/party/projection/party-started/prepare";
import preparePartyVenueSet from "./information/party/projection/venue-set/prepare";
import preparePartyEarlyBirdsRuleSet from "./information/party/projection/early-birds-rule-set/prepare";
import applyPartyEntryRulesSet from "./information/party/projection/entry-rules-set/apply";
import applyGuestListEntryRulesSet from "./information/guest-list/projection/entry-rules-set/apply";
import applyGuestListGuestCheckedIn from "./information/guest-list/projection/guest-checked-in/apply";
import applyWhoIsInGuestSignedIn from "./information/who-is-in/projection/guest-signed-in/apply";
import applyGuestListGuestSignedIn from "./information/guest-list/projection/guest-signed-in/apply";
import applyWhoIsInGuestSignedOut from "./information/who-is-in/projection/guest-signed-out/apply";
import applyGuestListGuestSignedOut from "./information/guest-list/projection/guest-signed-out/apply";
import applyPartyPartyStarted from "./information/party/projection/party-started/apply";
import applyPartyVenueSet from "./information/party/projection/venue-set/apply";
import applyPartyEarlyBirdsRuleSet from "./information/party/projection/early-birds-rule-set/apply";

export const events: EventRegistry = {
  "AdventVibes.EarlyBirdsRuleSet": {
    apply: [
      {
        information: "AdventVibes.Party",
        inline: true,
        addsTodoJob: false,
        prepare: preparePartyEarlyBirdsRuleSet,
        exec: applyPartyEarlyBirdsRuleSet
      }
    ],
    automate: []
  },
  "AdventVibes.EntryRulesSet": {
    apply: [
      {
        information: "AdventVibes.Party",
        inline: true,
        addsTodoJob: false,
        prepare: preparePartyEntryRulesSet,
        exec: applyPartyEntryRulesSet
      },
      {
        information: "AdventVibes.GuestList",
        inline: true,
        addsTodoJob: false,
        prepare: prepareGuestListEntryRulesSet,
        exec: applyGuestListEntryRulesSet
      }
    ],
    automate: []
  },
  "AdventVibes.GuestCheckedIn": {
    apply: [
      {
        information: "AdventVibes.GuestList",
        inline: true,
        addsTodoJob: false,
        prepare: prepareGuestListGuestCheckedIn,
        exec: applyGuestListGuestCheckedIn
      }
    ],
    automate: []
  },
  "AdventVibes.GuestSignedIn": {
    apply: [
      {
        information: "AdventVibes.WhoIsIn",
        inline: true,
        addsTodoJob: false,
        prepare: prepareWhoIsInGuestSignedIn,
        exec: applyWhoIsInGuestSignedIn
      },
      {
        information: "AdventVibes.GuestList",
        inline: true,
        addsTodoJob: false,
        prepare: prepareGuestListGuestSignedIn,
        exec: applyGuestListGuestSignedIn
      }
    ],
    automate: []
  },
  "AdventVibes.GuestSignedOut": {
    apply: [
      {
        information: "AdventVibes.WhoIsIn",
        inline: true,
        addsTodoJob: false,
        prepare: prepareWhoIsInGuestSignedOut,
        exec: applyWhoIsInGuestSignedOut
      },
      {
        information: "AdventVibes.GuestList",
        inline: true,
        addsTodoJob: false,
        prepare: prepareGuestListGuestSignedOut,
        exec: applyGuestListGuestSignedOut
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
  },
  "AdventVibes.VenueSet": {
    apply: [
      {
        information: "AdventVibes.Party",
        inline: true,
        addsTodoJob: false,
        prepare: preparePartyVenueSet,
        exec: applyPartyVenueSet
      }
    ],
    automate: []
  }
};