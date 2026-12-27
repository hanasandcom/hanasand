# Inspur guest inventory

Linux uses the LXD agent. New cloud-init guests install the Hanasand systemd watchdog.
Existing guests receive it on managed start once LXD exec is available.
A Linux guest with no functioning agent and no watchdog needs image repair.

PureDarwin Argon uses a launchd inventory job and LXD graphical console.
The job collects names only. It provides neither Linux LXD exec nor remote shell access.
The host timer reads the report from the Argon ext4 partition through a read-only descriptor.
The report parser drops privileges before interpreting guest filesystem data.
Invalid, incomplete and expired reports are ignored. No SSH key or guest listener is needed.

On Inspur run `sudo bash scripts/guest-agent/install-host.sh` to install the reader and timer.
Use `sudo bash scripts/guest-agent/install-argon.sh NAME` only for the validated Argon
disk layout on a stopped, backed-up, non-stateful VM with starts disabled during maintenance.
Publish the updated never-booted image and point the existing VM builder alias at it after testing.
Never publish a VM that has booted or contains user data.

The per-minute catalog job retains last observed services, installed units and system
executables across power changes for the same VM creation time and LXD UUID only.
Inventory timestamps describe the observation. Stopped guests do not run processes.
Authorized live command requests start stopped guests when a cached lookup cannot answer.
