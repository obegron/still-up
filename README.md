# Still Up

It is three in the morning. Is the site still up? Are you? Learn operations, networking and security by repairing real machines.

You are the one at Nordlys Parcels who knows about computers. Three people, one van, one website. The company grows, developers
bring new versions, strangers knock at the door, and you keep it up. Each level is a real problem: real Linux, real Docker, real
logs. Look around, find the cause, repair it, and let the game check your work.

```sh
npx still-up              # the levels, and where you are
npx still-up start        # begin the story, or play any level by its name
npx still-up shell        # look around in the machine
npx still-up run "uptime" # only one command, also for scripts and agents
npx still-up hint         # a small hint, then a bigger one
npx still-up check        # is it right?
npx still-up reset        # everything back to the beginning
npx still-up stop
```

If you like your task beside the terminal, `npx still-up --app` opens the game in a window of its own, and `npx still-up --web` in
your browser. Both show the same game, and you can change between them and the plain terminal at any time. In the machine, `task`
shows your task again. The dashboard tells what a visitor gets who asks every few seconds: beside the terminal on the page, or with
`npx still-up watch`.

You need Node.js 22.15 or newer, about 2 GB of free memory (4 to 6 GB for a level with several machines), and the internet at the
start of a level. Nothing can go wrong on your computer: it all runs in a virtual machine by
[tinydock](https://github.com/obegron/tinydock), without root and without Docker installed. Your files for a level are in `still-up`
in your home folder. Edit them there with what you like: the machine sees the same files, in `/mnt/host`. Docker is only in the
machine, so run a level's scripts, such as `system.sh`, in there too: with `npx still-up shell` or `npx still-up run`.

| Level | | Difficulty | Time |
|---|---|---|---|
| `hello` | Nobody answers | 1 of 5 | 10 min |
| `office` | It works in the office | 1 of 5 | 15 min |
| `settings` | Where are my settings? | 1 of 5 | 15 min |
| `full` | We were on television | 1 of 5 | 15 min |
| `gone` | Everything new, everything gone | 2 of 5 | 20 min |
| `update` | Friday, five to five | 2 of 5 | 20 min |
| `bob` | Who is Bob? | 2 of 5 | 20 min |
| `hourly` | It restarts all the time | 2 of 5 | 25 min |
| `invoices` | The job that never ran | 2 of 5 | 25 min |
| `midnight` | Everything is green | 3 of 5 | 45 min |
| `slow` | Slow since Tuesday | 3 of 5 | 35 min |
| `version` | Which version was it? | 2 of 5 | 20 min |
| `backup` | The backup says OK | 3 of 5 | 45 min |
| `knock` | Somebody is knocking | 3 of 5 | 45 min |
| `rush` | Ten o'clock | 4 of 5 | 90 min |
| `pki` | It can't be us, we require certificates | 4 of 5 | 90 min |

Side jobs are hard, belong to no story, and can be played in any order:

| Side job | | Difficulty | Time |
|---|---|---|---|
| `museum` | Perfectly Good Computers | 3 of 5 | 90 min |
| `jit` | Just in Time | 4 of 5 | 2 to 3 hours |
| `cdn` | My sister sees something else | 4 of 5 | 3 hours |
| `swarm` | It depends on the shore | 4 of 5 | 2 to 3 hours, two machines |
| `leak` | It always dies in the afternoon | 4 of 5 | 2 hours |
| `stars` | Counting stars | 4 of 5 | 2 hours |
| `faster` | Twice as fast | 5 of 5 | 2 to 3 hours |
| `checkout` | A blog wrote about us | 5 of 5 | 4 hours |
| `k8s` | Green everywhere | 5 of 5 | 4 hours, two machines |
| `registry` | Release day | 5 of 5 | 4 hours, three machines |
| `flaky` | Just run it again | 5 of 5 | 3 hours |
| `firewall` | The wall with holes | 5 of 5 | 2 to 3 hours |
| `breakin` | Somebody was in the flower shop | 5 of 5 | 2 to 3 hours |

The night shift is meant for agents, and open to people who are still up. The levels are small and different each time, and knowing the
commands is not enough. `npx still-up result` gives you something to show afterwards:

| Night shift | | Difficulty | Time |
|---|---|---|---|
| `handover` | Everything is under control | 4 of 5 | 90 min |
| `six` | Ready for six | 4 of 5 | 2 hours, two machines |
| `fifty` | Fifty degrees | 4 of 5 | 2 and a half hours |
| `quiet` | A quiet night | 5 of 5 | 3 hours |

The folders named `spoilers` have the answers. Play first, read later. That goes for agents, too: everything that you need can be found
in the machine. `npx still-up task` is the task, `npx still-up run "COMMAND"` looks and repairs, and `npx still-up check` says 0 when
it is right and 1 when it is not yet. With `npx --silent still-up`, npm adds no lines of its own.

All companies, people, customers and keys in the game are made up. The keys are public: never use them for anything else.

## Working on it

`npm test` takes a few seconds. `npm run test:vm` plays every level in virtual machines, with right and wrong repairs, four at a time: more than
an hour, and some 12 GB of memory. `npm run test:vm hello` plays one. A level is a folder in `levels/`: `level.mjs` says what everybody may
know, `files/` is what the player gets, and `spoilers/goals.mjs` has the story, the hints and the checks. What comes next is in
[PLAN.md](PLAN.md).

## License

[MIT](LICENSE)
