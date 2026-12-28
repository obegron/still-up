# SPOILERS: Mr. Jit, "Just in Time"

Side job, about 4 of 5, one machine. An idea of the emulator session, sent at the user's wish. The user has not seen the details.
Nothing of it was tried yet.

He runs a translation bureau and never does anything before it is needed. "Ask me once, I improvise. Ask me six times, I learn
it by heart." A slow translator (a stub), Redis for what he knows by heart, PostgreSQL for the texts, a worker with a queue.

- **He never looks twice.** The key in the cache is the number of the text, not its version. A corrected price stays wrong in translation.
- **He stops learning when it gets busy.** The worker skips learning while the queue is long, and it is long because nothing is
  learned. It does not recover by itself.
- **He never forgets.** Everything is kept without an end, Redis is full and refuses writes, and the front end swallows the error.
- Ways out, several each: a version or hash in the key, or deleting on change; learning at a low rate, or a second worker; an
  eviction policy, an end for each entry, or keeping only what is asked for often.
- Emptying Redis helps only until the next correction. No cache at all is right, but does far too much work.
- Jokes: he guesses ahead ("You had coffee three times, so I have removed tea") and starts from scratch when he was wrong. At the
  end: "Good. I was just about to do that."
- To think of: the faults may hide each other, so one after the other, each with its own goal. Count translations, not seconds.
