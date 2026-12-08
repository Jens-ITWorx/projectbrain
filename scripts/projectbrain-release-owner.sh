#!/bin/sh
# Install root:root 0755 as /usr/local/sbin/projectbrain-release-owner.
# Only this command belongs in the project release account's sudo allowlist.
set -eu
[ "$#" -eq 1 ] || exit 64
case "$1" in
  probe|prepare|drill|stop-drill|promote|recover) ;;
  *) exit 64 ;;
esac
exec /usr/bin/env -i PATH=/usr/bin:/bin:/usr/sbin:/sbin \
  /usr/bin/python3 -I -B /usr/local/libexec/projectbrain-release-owner.py "$1"
