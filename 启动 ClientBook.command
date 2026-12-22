#!/bin/zsh
cd "$(dirname "$0")" || exit 1
umask 077
unset GA_HOME GA_PORT
exec /usr/bin/python3 -B crm/launch.py "$@"
