# Who may connect to our server, 198.51.100.1 and 2001:db8::1

| What | Port | Who |
|---|---|---|
| The website | 80 | everybody, with IPv4 and IPv6 |
| SSH, for repairs | 22 | everybody, with IPv4 and IPv6. But one address at most 4 times in a minute |
| The meter of the transmitter | 9100 | only the office, 10.50.0.0/24 |
| The playlist (Redis, in the container playlist) | 6379 | only the studio, 10.60.0.0/24 |
| The console of the hosting company | all | only 10.0.2.2. It is the last way in when all else is broken, and your shell comes through it too |
| Everything else | | nobody, neither with IPv4 nor with IPv6 |

The server itself, and its containers, may connect to anywhere.
