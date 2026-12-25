import { runSshCommand, targetFor } from '../hostSshTransport.ts'
import { getLocalLxdInstance } from './lxd.ts'
import { physicalName } from './nginxInstances.ts'
import { validateVmLoginName } from './vmLoginUserData.ts'
import config from '#constants'

// No archive is unpacked on the host. Each guest reads or writes its own filesystem.
export const homeTransferScript = `set -euo pipefail
source_vm=$1
destination=$2
old=$3
new=$4
project=$5
test "$source_vm" != "$destination"
src() { lxc --project "$project" exec --mode non-interactive "$source_vm" -- "$@"; }
dst() { lxc --project "$project" exec --mode non-interactive "$destination" -- "$@"; }
src test -d "/home/$old" </dev/null
src test ! -L "/home/$old" </dev/null
src test ! -e "/home/$new" </dev/null
src test ! -L "/home/$new" </dev/null
srcfs=$(src stat -f -c %T /home </dev/null)
dstfs=$(dst stat -f -c %T /home </dev/null)
test -n "$srcfs" && test -n "$dstfs" || exit 1
# A submount could contain shared storage. Never import it or silently skip it.
src bash -ec 'if grep -q " /home/" /proc/self/mountinfo; then exit 1; fi' </dev/null
stage=$(dst mktemp -d /home/.transfer-XXXXXXXX </dev/null)
[[ "$stage" =~ ^/home/[.]transfer-[[:alnum:]]{8}$ ]] || exit 1
archive() { src tar --numeric-owner --sparse --one-file-system -C /home -cf - . </dev/null; }
archive | dst tar --numeric-owner --same-permissions -C "$stage" -xf -
# Compare against a second read, including file contents, modes, links and timestamps.
archive | dst tar --numeric-owner -C "$stage" -df -
dst bash -euc '
  stage=$1 old=$2 new=$3
  test -d "$stage/$old" && test ! -L "$stage/$old" || exit 1
  test -d "/home/$new" && test ! -L "/home/$new" || exit 1
  test ! -e "$stage/$new"
  test ! -L "$stage/$new"
  test ! -e /home/.original-login
  test ! -L /home/.original-login
  uid=$(id -u "$new")
  gid=$(id -g "$new")
  test "$uid" -ge 1000
  shopt -s dotglob nullglob
  for entry in "$stage"/*; do
    base=$(basename -- "$entry")
    if [[ "$base" != "$old" ]]; then
      test ! -e "/home/$base"
      test ! -L "/home/$base"
    fi
  done
  chown -hR "$uid:$gid" "$stage/$old"
  mv -T "/home/$new" /home/.original-login
  mv -T "$stage/$old" "/home/$new"
  for entry in "$stage"/*; do mv -T "$entry" "/home/$(basename -- "$entry")"; done
  rmdir "$stage"
  sync
' transfer "$stage" "$old" "$new" </dev/null
if [[ "$srcfs" == "$dstfs" ]]; then echo compatible; else echo converted; fi
`

export async function transferHome(source: string, target: string) {
    const host = config.vm_host_id === 'ovhcloud' ? 'ovh' : config.vm_host_id
    if (host !== 'inspur' && host !== 'ovh') throw new Error('Unknown transfer host')
    const login = (await getLocalLxdInstance(source)).config?.['user.hanasand.disk_login'] || source
    const args = [await physicalName(source), await physicalName(target), login, target, config.lxd_project || 'default']
    for (const arg of args) validateVmLoginName(arg)
    const receipt = await runSshCommand(targetFor(host), 'timeout 7200 bash -s -- ' + args.join(' '), homeTransferScript,
        { timeoutMs: 7210000 })
    if (receipt !== 'converted' && receipt !== 'compatible') throw new Error('Missing copy verification')
    return receipt
}
