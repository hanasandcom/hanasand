#include <mach/mach.h>
#include <sys/sysctl.h>
#include <sys/mount.h>
#include <net/if.h>
#include <ifaddrs.h>
#include <unistd.h>
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    host_t host = mach_host_self();
    natural_t cpus;
    processor_info_array_t ticks;
    mach_msg_type_number_t size = HOST_VM_INFO64_COUNT;
    vm_statistics64_data_t vm;
    uint64_t total;
    size_t len = sizeof(total);
    struct statfs fs;
    int mib[] = {CTL_KERN, KERN_PROC, KERN_PROC_ALL, 0};
    if (sysctlbyname("hw.memsize", &total, &len, NULL, 0) ||
        statfs("/", &fs) ||
        host_statistics64(host, HOST_VM_INFO64, (host_info64_t)&vm, &size) ||
        host_processor_info(host, PROCESSOR_CPU_LOAD_INFO, &cpus, &ticks, &size)) return 1;
    if (sysctl(mib, 4, NULL, &len, NULL, 0)) return 1;
    struct kinfo_proc *p = malloc(len);
    if (!p || sysctl(mib, 4, p, &len, NULL, 0)) return 1;
    free(p);
    printf("{\"Processes\":%zu,\"Total\":%llu,\"Page\":%d,\"Free\":%u,\"Active\":%u,\"Inactive\":%u,",
           len / sizeof(*p), total, getpagesize(), vm.free_count, vm.active_count, vm.inactive_count);
    printf("\"Block\":%u,\"Blocks\":%llu,\"Avail\":%llu,\"Unused\":%llu,\"Type\":\"%s\",",
           fs.f_bsize, fs.f_blocks, fs.f_bavail, fs.f_bfree, fs.f_fstypename);
    printf("\"Hz\":%ld,\"CPU\":[", sysconf(_SC_CLK_TCK));
    for (unsigned i = 0; i < cpus; i++) {
        integer_t *t = ticks + i * CPU_STATE_MAX;
        printf("%s[%u,%u,%u,%u]", i ? "," : "", t[CPU_STATE_USER], t[CPU_STATE_SYSTEM],
               t[CPU_STATE_IDLE], t[CPU_STATE_NICE]);
    }
    printf("],\"Network\":{");
    struct ifaddrs *interfaces;
    if (!getifaddrs(&interfaces)) {
        const char *sep = "";
        for (struct ifaddrs *a = interfaces; a; a = a->ifa_next) {
            if (!a->ifa_addr || a->ifa_addr->sa_family != AF_LINK || !a->ifa_data) continue;
            struct if_data *d = a->ifa_data;
            printf("%s\"%s\":[%u,%u,%u,%u,%u,%u]", sep, a->ifa_name, d->ifi_ibytes,
                   d->ifi_obytes, d->ifi_ipackets, d->ifi_opackets, d->ifi_ierrors, d->ifi_oerrors);
            sep = ",";
        }
        freeifaddrs(interfaces);
    }
    puts("}}");
    return 0;
}
