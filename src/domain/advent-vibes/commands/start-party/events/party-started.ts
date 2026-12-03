import {NamedEvent} from "@lib/types/message";

export type PartyStarted = NamedEvent<'AdventVibes.PartyStarted', {
  party: string;
  name: string;
}>;
