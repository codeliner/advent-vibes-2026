import {QueryRegistry} from "@lib/types/query-registry";
import resolveNow from "./information/now/resolve";
import resolvePing from "./information/ping/resolve";
import resolveWhoIsIn from "./information/who-is-in/resolve";
import resolveWhoHasASpot from "./information/who-has-a-spot/resolve";
import resolveWaitlist from "./information/waitlist/resolve";
import resolveCheckedIn from "./information/checked-in/resolve";
import resolveSpotsLeft from "./information/spots-left/resolve";
import resolveVenue from "./information/venue/resolve";
import resolveHowManyIn from "./information/how-many-in/resolve";

export const queries: QueryRegistry = {
  // Register queries here
  "AdventVibes.Now": {
    resolve: resolveNow,
  },
  "AdventVibes.Ping": {
    resolve: resolvePing,
  },
  "AdventVibes.WhoIsIn": {
    resolve: resolveWhoIsIn,
  },
  "AdventVibes.WhoHasASpot": {
    resolve: resolveWhoHasASpot,
  },
  "AdventVibes.Waitlist": {
    resolve: resolveWaitlist,
  },
  "AdventVibes.CheckedIn": {
    resolve: resolveCheckedIn,
  },
  "AdventVibes.SpotsLeft": {
    resolve: resolveSpotsLeft,
  },
  "AdventVibes.Venue": {
    resolve: resolveVenue,
  },
  "AdventVibes.HowManyIn": {
    resolve: resolveHowManyIn,
  },
};
