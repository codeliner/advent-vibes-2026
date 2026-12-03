import {NamedEvent} from "@lib/types/message";

export type EntryRulesSet = NamedEvent<'AdventVibes.EntryRulesSet', {
  party: string;
  oldCapacity: number | undefined;
  newCapacity: number;
  closesAt: string;
}>;
