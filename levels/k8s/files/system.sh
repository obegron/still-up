#!/bin/sh
# Brings out cinema.yaml. The programs are in the shared folder site/, and a pod only takes a new one when it starts
cd "$(dirname "$0")" || exit 1
kubectl apply -f cinema.yaml
