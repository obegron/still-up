# Plan

No causes or answers here, so that people who want to play can read it.

## The story

Nordlys Parcels grows from one container to a cluster. The same people all the way: Ingrid (customer service), Jonas (built the
first system, always somewhere else), Maja (the first developer). Operations keep it up, developers bring new versions. Every
level can also be played by itself. Easy ones come first, and each teaches one or two things that later ones need.

| Chapter | Levels | State |
|---|---|---|
| One van | `hello`, `office`, `full`, `gone`, `update` | done |
| Growing | `hourly`, `midnight`, `backup`, a program that gets slower every day | the first two are done, a puzzle exists for the last |
| The big day | tickets for the tour of a famous (invented) singer are sent as parcels: a rush with a known date. Prepare, or be surprised. Scored by customers served and failed | idea |
| Strangers | a break-in, a changed website, `pki` | `pki` done, puzzles exist |
| Many machines | firewall, registry, swarm, Kubernetes | puzzles exist. Need several VMs |

## Side jobs

Hard puzzles outside the story, in any order. `start` never picks them by itself. `breakin` is done. Next those for one machine: `leak`, `firewall`,
`cgroups`, `sysctl`, `flaky`. Then those for several: `checkout`, `cdn`, `registry`, `swarm`, `k8s`.

## Ideas

- **A dashboard.** Players choose: get a finished one, or build the monitoring, alerts and repairs as a way of its own. The
  finished one is a small page of the game: requests, errors, response time, what answers. It shows the symptom, never the cause.
  Later: a dashboard that is green while customers are not served.
- **The mission beside the terminal**, in a browser or a window of its own, like `--web` and `--app` of tinydock: the messages,
  the current task, hints and check at the side. The plain terminal stays, because it feels like a real machine. There too, reading
  the task again should be easier.
- A local model as a colleague, or as an attacker (only if asked for). Every level must work without one.
- `docker compose` in the machine. tinydock has it now.
- **Behind the scenes: learning tinydock too**, without it taking over the game. After a solved level, one line offers
  `npx still-up behind`: two or three tinydock commands to try on the machine that still runs. Whoever does not ask never sees more.
  Later perhaps a side job where looking at the machine from outside is the point. To be tried with one level first.

## Rules for a level

- Checks look at what customers get, not at how it was repaired. Any good repair passes.
- "Not yet" says what is wrong for whom, and never why.
- A play test shows: it fails before the repair, passes after at least one right one, and still fails after the usual half repairs.
