import {NamedEvent} from "@lib/types/message";

export type GuestCheckedIn = NamedEvent<'AdventVibes.GuestCheckedIn', {
  party: string;
  person: string;
}>;
