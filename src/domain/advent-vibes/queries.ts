import {QueryRegistry} from "@lib/types/query-registry";
import resolveNow from "./information/now/resolve";

export const queries: QueryRegistry = {
  // Register queries here
  "AdventVibes.Now": {
    resolve: resolveNow,
  },
};
