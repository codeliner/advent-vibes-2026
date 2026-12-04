import {NamedEvent} from "@lib/types/message";

export type EarlyBirdsRuleSet = NamedEvent<'AdventVibes.EarlyBirdsRuleSet', {
  party: string;
  hours: number;
}>;
