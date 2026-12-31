# Plan

No causes or answers here, so that people who want to play can read it.

## The story

Nordlys Parcels grows from one container to a cluster. The same people all the way: Ingrid (customer service), Jonas (built the
first system, always somewhere else), Maja (the first developer). Operations keep it up, developers bring new versions. Every
level can also be played by itself. Easy ones come first, and each teaches one or two things that later ones need.

| Chapter | Levels | State |
|---|---|---|
| One van | `hello`, `office`, `settings`, `full`, `gone`, `update` | done |
| Growing | `bob`, `hourly`, `invoices`, `midnight`, `slow`, `version`, `backup` | done |
| Strangers | `knock`, and `pki` after the big day | done |
| The big day | `rush`: tickets for a tour are sent as parcels, a rush with a known day and hour. Scored by the people who saw an error | done |
| Many machines | registry, swarm, Kubernetes | as side jobs. They need several VMs |

## Side jobs

Hard puzzles outside the story, in any order. `start` never picks them by itself. `leak`, `breakin`, `firewall`, `stars` (the puzzle
cgroups), `faster` (sysctl), `flaky`, `checkout` and `cdn` are done, all
in one machine, `registry` has three machines, `swarm` two, and `k8s` two with Kubernetes. `museum` and `jit` are the funny ones,
each with a person of its own: Terry Two-Bits and Mr. Jit.

## Two ways to play

`lib/game.mjs` is the game and prints nothing. `lib/cli.mjs` shows it in a terminal, and `lib/web.mjs` with `lib/page/` on a page, with
the task beside a terminal (`--web`, `--app`). Both can be open together: the state is in a file, and one of them at a time changes the
machine. The page is only for this computer, has a secret key in its address, and is never told a hint or a task before its time.

## Night shift

A third group, meant for agents, and open to people: small levels, two machines at most, no Kubernetes. They are less about knowing
commands and more about judgment: doubt what you are told, do no harm, know when it is really repaired. The cast are agents.
Names, places and faults change with each start, so that old answers help less. At the end there is a result to show: time, checks,
hints, and customers who noticed. `handover`, `six` (IPv6), `fifty` (freezers, after what happened in France and Sweden in the autumn of 2026) and `quiet` (a harbour in which most red lamps must be left alone) are done. Next: "Don't wake anybody".

The number of the night (`seed`) goes to `make`, `after` and `check`. `STILL_UP_SEED=5` plays a certain one.
`ipv6` in level.mjs has the ports that several machines open for each other over IPv6. Without it they have only IPv4.

## Ideas

- **More of the dashboard.** The finished one is there: a visitor who asks every few seconds (`lib/watch.mjs`), and shows the symptom and
  never the cause. Later: build the monitoring, alerts and repairs as a way of its own, and a level whose dashboard is green while
  customers are not served.
- A local model as a colleague, or as an attacker (only if asked for). Every level must work without one.
- `docker compose` in the machine. tinydock has it now.

## Rules for a level

- `expressions` of a goal, and `endExpressions`, give the beginning of a line and the face of who says it: happy, proud, worried,
  frustrated or shocked. Without one it is neutral. The faces are in `lib/page/portraits/NAME/`.
- A check that takes long says what it does: `tell(text)`. Nothing that the task does not say.
- `watch` in level.mjs says what the visitor of the dashboard asks for. Only what changes nothing: no logs that the player reads, no
  caches, no counted requests. Otherwise the level has none. Test it with `STILL_UP_WATCH=1 npm run test:vm LEVEL`.
- Checks look at what customers get, not at how it was repaired. Any good repair passes.
- No verdict depends on how fast the computer is. Where something is slow, count the work that it makes, and not the seconds.
- "Not yet" says what is wrong for whom, and never why.
- A play test shows: it fails before the repair, passes after at least one right one, and still fails after the usual half repairs.
