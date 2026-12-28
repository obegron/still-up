# SPOILERS: Terry Two-Bits and the Museum of Perfectly Good Computers

Side job, 3 of 5, funny, 60 to 90 minutes, one machine. The user came up with the character and the museum and gave the name;
the emulator session worked out details. Keep "32" out of the title and the first texts: it gives the cause away. He is a
character of his own: no name, logo, music, face or catchphrase of a real channel.

- The night of 2038-01-19, shortly after 03:14:08, with the damage done. A signed 32-bit clock jumps to 1901-12-13 20:45:52.
  Visitors came in 1901 and owe 136 years of parking, members have ages below zero, exhibits are "Coming soon".
- **He accepts only 32 bits in his software** (the user's rule). So 64 bits do not pass. The way out is unsigned, good until 2106:
  in Node `>>> 0` in place of `| 0`. But then dates before 1970 break: 1962-05-01 becomes 2098-06-06. His oldest exhibits have such dates.
- One service wraps, another refuses: "integer out of range" in PostgreSQL. What was written wrongly in that night needs a repair, too.
- Setting the clock back "repairs" it as well. The check sets the clock itself. "Nice. Can you do that for the whole world?"
- Needs a tinydock whose clock goes past 2038 (after 0.39.0). Get images before the clock moves. Real 32-bit programs do not run
  in the machine. Files outside of containers have the real date.
