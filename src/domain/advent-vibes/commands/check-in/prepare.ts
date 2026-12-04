import {Command} from "@lib/types/message";
import {Payload} from "./payload";
import {State} from "./state";
import {ServiceRegistry} from "@lib/types/service-registry";
import {EventStore} from "@lib/event-store/event-store";
import {MatchOperator} from "@lib/event-store/event-matcher";
import {SERVICE_KEY_EVENT_STORE} from "../../services";
import {GuestCheckedIn} from "./events/guest-checked-in";
import {GuestSignedOut} from "../change-my-mind/events/guest-signed-out";
import countMeInPrepare from "../count-me-in/prepare";

export default async function prepare(cmd: Command<Payload>, services: ServiceRegistry): Promise<State> {
  const es = services.get<EventStore>(SERVICE_KEY_EVENT_STORE);

  // The slot (taken/waiting/nolimit, incl. waitlist promotion and legacy events) is derived
  // exactly like for Count Me In, so both commands agree on who holds a spot.
  // Count Me In has the same payload shape (party, person).
  const {existingSlot} = await countMeInPrepare(cmd, services);

  const events = await es.load<GuestCheckedIn | GuestSignedOut>(
    'advent_vibes_stream',
    {
      '$eventName': {
        evtProp: "name",
        val: ['AdventVibes.GuestCheckedIn', 'AdventVibes.GuestSignedOut'],
        op: MatchOperator.EQ
      },
      'party': {
        evtProp: "payload",
        val: cmd.payload.party,
        op: MatchOperator.EQ
      }
    }
  );

  let checkedIn = false;

  for await (const e of events) {
    // Other guests' events are irrelevant
    if (e.payload.person !== cmd.payload.person) continue;

    if (e.name === 'AdventVibes.GuestCheckedIn') {
      checkedIn = true;
    } else if (e.name === 'AdventVibes.GuestSignedOut') {
      // Leaving the party revokes the check-in
      checkedIn = false;
    }
  }

  return {existingSlot, checkedIn};
}
