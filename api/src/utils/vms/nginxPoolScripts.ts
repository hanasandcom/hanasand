export const projectHealth = `cloud-init status | grep -qx 'status: done'
if [[ -n "$1" ]]; then
    test "$(id -u "$1")" = 1000
    test "$(getent passwd "$1" | cut -d: -f6)" = "/home/$1"
    test "$(stat -c %u "/home/$1/project")" = 1000
    test "$(hostname)" = "$1"
    test "$(systemctl show -p User --value hanasand-nextjs.service)" = "$1"
fi
systemctl is-active --quiet hanasand-nextjs.service
curl --max-time 3 -fsS http://127.0.0.1:3000/ >/dev/null`

export const health = `cloud-init status | grep -qx 'status: done'
grep -q '^Running' /var/lib/hanasand-vm-setup/status
systemctl is-active --quiet nginx
curl --max-time 2 -fsS http://127.0.0.1/ >/dev/null`

// All variable data is passed as arguments. This machine has never belonged to
// another tenant. Once reserved it is permanently excluded from replenishment.
const renameGuest = `old=$1
name=$2
state=/var/lib/hanasand-vm-setup/status
printf 'Provisioning\\tPublishing website\\n' > "$state"
test "$(id -u "$old")" = 1000
! getent passwd "$name" >/dev/null || exit 1
usermod -l "$name" -d "/home/$name" -m "$old"
groupmod -n "$name" "$old"
hostname "$name"
printf '%s\\n' "$name" > /etc/hostname
sed -i "s/^127[.]0[.]1[.]1 .*/127.0.1.1 $name $name/" /etc/hosts
printf 'preserve_hostname: true\\nmanage_etc_hosts: false\\n' > /etc/cloud/cloud.cfg.d/99-hanasand-hostname.cfg
sed -i "s/$old/$name/g" /var/lib/cloud/instance/cloud-config.txt
`
export const projectScript = (prepare: string) => `systemctl stop hanasand-nextjs.service
${renameGuest}
sed -i "s/$old/$name/g" /etc/systemd/system/hanasand-nextjs.service
systemctl daemon-reload
${prepare}
systemctl start hanasand-nextjs.service
# Probe at short intervals while Next.js binds its socket. Keep the longer
# retry window for slow starts and transient HTTP failures.
wait_for_project() {
    local url=http://127.0.0.1:3000/
    for attempt in {1..10}; do
        curl -fs --max-time 3 "$url" && return 0
        [[ $? == 7 ]] || break
        sleep 0.1
    done
    curl -fsS --retry 10 --retry-connrefused --retry-delay 1 --max-time 3 "$url"
}
wait_for_project >/dev/null
printf 'Running\\tSetup complete\\n' > "$state"`
export const assignProject = projectScript('')
export const configure = `${renameGuest}
if [[ -n "$3" ]]; then
    root=/usr/share/nginx/html
    file=$(mktemp "$root/.index.XXXXXXXX")
    printf '%s' "$3" | base64 -d > "$file"
    chmod 0644 "$file"
    chown nginx:nginx "$file"
    mv -fT "$file" "$root/index.html"
    curl --max-time 2 -fsS http://127.0.0.1/ | cmp - "$root/index.html"
else
    curl --max-time 2 -fsS http://127.0.0.1/ >/dev/null
fi
printf 'Running\\tSetup complete\\n' > "$state"`
