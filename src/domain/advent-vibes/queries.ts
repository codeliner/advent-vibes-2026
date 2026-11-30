import {QueryRegistry} from "@lib/types/query-registry";
import resolveNow from "./information/now/resolve";
import resolvePing from "./information/ping/resolve";

export const queries: QueryRegistry = {
  // Register queries here
  "AdventVibes.Now": {
    resolve: resolveNow,
  },
  "AdventVibes.Ping": {
    resolve: resolvePing,
  },
};
