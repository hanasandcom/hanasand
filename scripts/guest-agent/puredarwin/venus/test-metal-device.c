// Link with airjitd/vulkan/vk.c alone in an Argon guest with the Venus ICD.
#include <stdarg.h>
#include <stdio.h>
#include <string.h>
#include "airjitd/select.h"
#include "airjitd/vulkan/vk.h"

enum pd_backend_kind pd_backend_forced(void) { return PD_BACKEND_NONE; }

void logmsg(const char *fmt, ...) {
    va_list args;
    va_start(args, fmt);
    vfprintf(stderr, fmt, args);
    va_end(args);
    fputc('\n', stderr);
}

int main(void) {
    const char *instance[] = {"VK_KHR_surface", "VK_KHR_wayland_surface"};
    const char *device[] = {"VK_KHR_swapchain"};
    struct pd_vk_handles handles = {0};
    char name[256] = {0};

    pd_vk_want_extensions(instance, 2, device, 1);
    int present = pd_vk_start(&handles);
    if (!pd_vk_identity(name, sizeof name, NULL, NULL) || !strstr(name, "Tesla V100")) {
        fprintf(stderr, "Expected V100, got %s (%s)\n", name, pd_vk_reason());
        return 1;
    }
    printf("Executor device: %s\n", name);
    if (present == 0)
        return handles.device ? 0 : 1;
    fprintf(stderr, "%s\n", pd_vk_reason());
    if (handles.device || !strstr(pd_vk_reason(), "without VK_KHR_swapchain"))
        return 1;
    return 2; // Offscreen only. Do not count this as a presentation pass.
}
