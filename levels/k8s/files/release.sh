#!/bin/sh
# usage: sh release.sh VERSION
kubectl set env deployment/site "VERSION=$1"
kubectl rollout status deployment/site
