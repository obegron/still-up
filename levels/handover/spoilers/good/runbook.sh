#!/bin/sh
# Safe in every night. A cook who is asked to go finishes the work and frees the stove. If it is taken after that, nobody is there
docker stop kitchen-1 kitchen-2
docker exec queue redis-cli DEL stove
docker start kitchen-1 kitchen-2
