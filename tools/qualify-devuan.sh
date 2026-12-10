#!/usr/bin/env bash
# Run as root under a private mount namespace on the disposable hosted runner.
set -euo pipefail
checkout=$(realpath "$1")
input=$(realpath "$2")
output=$(realpath "$3")
node_bin=$(realpath "$4")
version=$5
commit=$6
stage=$(mktemp -d)
root="$stage/root"
cleanup() {
  for m in /work /inputs /sys /proc /dev; do
    mountpoint -q "$root$m" && umount -R "$root$m"
  done
  for m in /work /inputs /sys /proc /dev; do
    if mountpoint -q "$root$m"; then return 1; fi
  done
  rm -rf "$stage"
}
trap cleanup EXIT
# Devuan Release Signing (Excalibur), https://www.devuan.org/os/keyring
fingerprint=9F8D6C74DE661075FD171BE3B3982868D104092C
curl --fail --silent --show-error --retry 3 --max-time 60 \
  "https://keyserver.ubuntu.com/pks/lookup?op=get&search=0x$fingerprint" > "$stage/key.asc"
mkdir -m 700 "$stage/gpg"
actual=$(gpg --homedir "$stage/gpg" --batch --with-colons --show-keys "$stage/key.asc" |
  awk -F: '$1=="pub"{nextf=1; next} nextf && $1=="fpr"{print $10; nextf=0}')
[[ "$actual" == "$fingerprint" ]]
gpg --batch --dearmor < "$stage/key.asc" > "$stage/devuan.gpg"
# minbase adds every Priority: required package, including sysv-rc. Devuan's
# sysvinit-core accepts OpenRC as its service manager when selected explicitly.
mmdebstrap --variant=apt --architectures=amd64 --keyring="$stage/devuan.gpg" \
  --include=openrc,sysvinit-core,passwd,dbus-x11,xauth,xvfb,sway,swaybg,fonts-dejavu-core,libgl1-mesa-dri,python3,ca-certificates \
  excalibur "$root" http://deb.devuan.org/merged
install -m 644 "$stage/devuan.gpg" "$root/etc/apt/trusted.gpg.d/devuan-excalibur.gpg"
mkdir -p "$root"/{work,inputs,outputs,sys,proc,dev}
mount --rbind /dev "$root/dev"
mount --make-rslave "$root/dev"
mount -t proc proc "$root/proc"
mount --rbind /sys "$root/sys"
mount --make-rslave "$root/sys"
mount --bind "$checkout" "$root/work"
mount --bind "$input" "$root/inputs"
mount -o remount,bind,ro "$root/work"
mount -o remount,bind,ro "$root/inputs"
install -m 755 "$node_bin" "$root/usr/local/bin/node"
chroot "$root" useradd --create-home --user-group desktopqa
chroot "$root" install -d -o desktopqa -g desktopqa -m 0700 /outputs
chroot "$root" /bin/sh -eu -c 'export DEBIAN_FRONTEND=noninteractive; apt-get update; apt-get install -y --no-install-recommends /inputs/*.deb'
chroot "$root" runuser -u desktopqa -- env -i HOME=/home/desktopqa USER=desktopqa PATH=/usr/local/bin:/usr/bin:/bin \
  dbus-run-session -- python3 /work/tools/qualify-package-set.py exercise devuan-deb \
  --input /inputs --output /outputs --version "$version" --commit "$commit"
# Keep the host artifact directory owned by the runner, including on failure.
receipt="$root/outputs/devuan-deb.json"
[[ -f "$receipt" && ! -L "$receipt" && -s "$receipt" ]]
install -o "$(stat -c %u "$output")" -g "$(stat -c %g "$output")" -m 0644 \
  "$receipt" "$output/devuan-deb.json"
