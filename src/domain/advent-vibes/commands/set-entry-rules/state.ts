export type State = {
  party: string | undefined;
  // capacity currently in effect (latest EntryRulesSet); undefined if rules were never set
  capacity: number | undefined;
  // closesAt currently in effect; undefined if rules were never set
  closesAt: string | undefined;
}
