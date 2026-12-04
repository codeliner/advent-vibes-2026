import {NamedEvent} from "@lib/types/message";

export type VenueSet = NamedEvent<'AdventVibes.VenueSet', {
  party: string;
  venue: string;
  revealAt: string;
}>;
