export type State = {
  // undefined: party not started
  party: string | undefined;
  // hours currently in effect (latest EarlyBirdsRuleSet); undefined if never set
  hours: number | undefined;
}
