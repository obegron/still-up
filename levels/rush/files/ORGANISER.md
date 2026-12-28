# The computer of the concert organiser

It is not ours, and we cannot change it. It takes **at most 5 questions at the same time**, and answers the sixth with 503.

| Request | Answer |
|---|---|
| `GET /left` | how many tickets are left. Takes half a second |
| `POST /sell?id=ID` | sells one ticket for the order ID: 200, or 409 when there are none left. Takes a third of a second. Asked twice, it sells two |
| `GET /order?id=ID` | 200 if a ticket has been sold for the order ID, and 404 if not. Quick, but it counts as a question too |

Until Friday at ten, all of this is only practice. `sh rehearsal.sh` begins with new tickets each time.
