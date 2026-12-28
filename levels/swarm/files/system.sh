#!/bin/sh
# Brings out stack.yml and the folder ferry/, on machine 1. Services that are not in stack.yml any more are removed
cd "$(dirname "$0")" || exit 1
docker stack deploy --detach=true --prune --resolve-image never -c stack.yml ferry || exit 1
# The program is in the shared folder, so a container only takes a new one when it starts again
for service in $(docker stack services --format '{{.Name}}' ferry); do docker service update --quiet --detach=true --force $service; done
