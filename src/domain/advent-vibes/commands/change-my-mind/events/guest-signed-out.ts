import {NamedEvent} from "@lib/types/message";

export type GuestSignedOut = NamedEvent<'AdventVibes.GuestSignedOut', {
  party: string;
  person: string;
}>;
