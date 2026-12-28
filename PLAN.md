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
in one machine. Next: `registry`, `swarm`, `k8s`. The last two need several machines.

## Ideas

- **A dashboard.** Players choose: get a finished one, or build the monitoring, alerts and repairs as a way of its own. The
  finished one is a small page of the game: requests, errors, response time, what answers. It shows the symptom, never the cause.
  Later: a dashboard that is green while customers are not served.
- **The mission beside the terminal**, in a browser or a window of its own, like `--web` and `--app` of tinydock: the messages,
  the current task, hints and check at the side. The plain terminal stays, because it feels like a real machine. There too, reading
  the task again should be easier.
- **The museum of 32 bits** (side job, 3 of 5, funny): the night of 2038-01-19 in a small museum of old computers. Its owner accepts
  only 32 bits in his software, on principle, so a repair with 64 bits does not pass. All services have the same trouble, and his
  oldest exhibits are from before 1970. He is a character of his own, with a name of his own. Needs the tinydock after 0.39.0,
  whose clock goes to 2099.
- A local model as a colleague, or as an attacker (only if asked for). Every level must work without one.
- `docker compose` in the machine. tinydock has it now.

## Rules for a level

- Checks look at what customers get, not at how it was repaired. Any good repair passes.
- No verdict depends on how fast the computer is. Where something is slow, count the work that it makes, and not the seconds.
- "Not yet" says what is wrong for whom, and never why.
- A play test shows: it fails before the repair, passes after at least one right one, and still fails after the usual half repairs.
