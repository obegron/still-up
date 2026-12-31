# Room for the big ferry

The Nordstjerna comes at six, and needs the piers 1 and 2, both of them. `change.mjs` makes them free at four o'clock.

**The rules**, from Nox:

1. A boat only fits at a pier that is at least as long as the boat. Some piers are closed.
2. A boat with `power` has frozen fish in it. It only lies at piers with `power`, and not for a minute at another one.
3. On a boat that is `sleeping`, people sleep. It is not moved.
4. As few moves as possible. Each of them wakes the seagulls. If both piers are free already, nothing is moved.
5. Boats come when they want to, also while you are at it. One that has just come is a boat like all others.
6. If it cannot be done, all boats that were here lie where they lay before. If that is clear from the beginning, not one of them is
   moved. `change.mjs` then ends with the code 3, and I wake the captain. If the piers 1 and 2 are free, it ends with 0.

**The harbour** is at the address in `HARBOUR`:

- `GET /` gives `{"version": 7, "piers": [{"name": 1, "length": 60, "power": true, "closed": false, "boat": "Saga"}, ...],
  "boats": {"Saga": {"length": 45, "power": false, "sleeping": false}, ...}}`. The version changes with everything that happens.
- `POST /move` with `{"boat": "Saga", "to": 4, "version": 7}` moves a boat. Before it, `version` must be the one of now.
  - 200: it is done.
  - 409: no, and nothing has happened. The version is an old one, or the pier is taken, closed or too short.
  - 503: the harbour is busy, and nothing has happened. Later, perhaps.
  - No answer at all: that happens, too. Then the boat was moved, or it was not.

The harbour only says no to what is impossible. It knows nothing about fish and sleep. That is our part.

**The model**: `sh model.sh` in the machine plays the harbour of `model.json`, and lets `change.mjs` loose on it. It can also play
`trouble`, counted in requests to move something: `{"busy": [1], "lost": [2], "lostBefore": [3], "comes": {"after": 1, "name": "Ran", "to": [5, 4],
"length": 20, "power": false, "sleeping": true}}`. That is a harbour which is busy at the first request, does the second one without an
answer, forgets the third one without an answer, and gets a visitor after the first boat was moved, at the first pier of the
list that is free.
