import {NamedEvent} from "@lib/types/message";

export type GuestSignedIn = NamedEvent<'AdventVibes.GuestSignedIn', {
  party: string;
  person: string;
}>;
