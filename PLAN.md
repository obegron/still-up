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
in one machine. Next: `registry`, `swarm`, `k8s`.
Those need several machines, and the game must learn to start them.

## Ideas

- **A dashboard.** Players choose: get a finished one, or build the monitoring, alerts and repairs as a way of its own. The
  finished one is a small page of the game: requests, errors, response time, what answers. It shows the symptom, never the cause.
  Later: a dashboard that is green while customers are not served.
- **The mission beside the terminal**, in a browser or a window of its own, like `--web` and `--app` of tinydock: the messages,
  the current task, hints and check at the side. The plain terminal stays, because it feels like a real machine. There too, reading
  the task again should be easier.
- **Two funny side jobs**, each in one machine: *Terry Two-Bits* and his Museum of Perfectly Good Computers (3 of 5, waits for the
  tinydock after 0.39.0), and *Mr. Jit*, who runs a translation bureau and does nothing before it is needed (4 of 5). What is
  behind them is in `ideas/`, which is full of spoilers.
- A local model as a colleague, or as an attacker (only if asked for). Every level must work without one.
- `docker compose` in the machine. tinydock has it now.

## Rules for a level

- Checks look at what customers get, not at how it was repaired. Any good repair passes.
- No verdict depends on how fast the computer is. Where something is slow, count the work that it makes, and not the seconds.
- "Not yet" says what is wrong for whom, and never why.
- A play test shows: it fails before the repair, passes after at least one right one, and still fails after the usual half repairs.
