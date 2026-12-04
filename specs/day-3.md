I'm playing Advent of Vibes, day 3: "The ones who never wavered".
Implement the contract exactly (fetch and read it): https://adventvibes.itsybit.se/contract.md
Today's requirement, from Santa: The organiser can switch on early birds for a party. Then people with a spot who have never changed their mind about that party see the place an hour before everyone else. Everyone else waits for the reveal time. It includes everything that happened before today.
What is new on this day:
Rule: `SetEarlyBirds` replies `{ ok: true }`. With early birds on, `venue` answers the place to a person who holds a spot and has never changed their mind at that party (not once, at any time since the first night) from `hours` before `revealAt`. Everyone else sees it from `revealAt`.
Santa sends SetEarlyBirds {"party":"p1","hours":1}. Replies: { ok: true }. Early birds see the place this many hours sooner.
CHANGED (you already handle this; its rules change today): Santa asks venue {"party":"p1","person":"astrid"}. Answer: "the old mill"  (or null). with early birds on, a person with a spot who has never changed their mind at that party (at any time since the first night) sees the place from "hours" before revealAt. Everyone else from revealAt. Otherwise null.
Keep everything from earlier days working. Use Santa's X-Now as the time, never your own clock (the contract says how a question's X-Now counts).
