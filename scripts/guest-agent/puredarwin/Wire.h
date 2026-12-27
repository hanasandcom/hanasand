#pragma once
#include <stdint.h>

// VirtIO 1.2 section 5.10. The guest target is little-endian x86_64.
struct __attribute__((packed)) Wire {
    uint64_t source, destination;
    uint32_t sport, dport, length;
    uint16_t type, op;
    uint32_t flags, credit, forwarded;

    bool decode(uint32_t bytes, uint32_t cid, vsock_operation &result) const {
        if (bytes < sizeof(Wire) || length != bytes - sizeof(Wire) ||
            length > 65536 || type != 1 || source != 2 || destination != cid ||
            (op != 5 && length) || (op != 4 && flags)) return false;
        switch (op) {
            case 1: result = VSOCK_REQUEST; break;
            case 2: result = VSOCK_RESPONSE; break;
            case 3: result = VSOCK_RESET; break;
            case 4:
                if (!flags || flags > 3) return false;
                result = flags == 3 ? VSOCK_SHUTDOWN :
                         flags == 1 ? VSOCK_SHUTDOWN_RECEIVE : VSOCK_SHUTDOWN_SEND;
                break;
            case 5: result = VSOCK_PAYLOAD; break;
            case 6: result = VSOCK_CREDIT_UPDATE; break;
            case 7: result = VSOCK_CREDIT_REQUEST; break;
            default: return false;
        }
        return true;
    }

    bool encode(vsock_operation operation) {
        flags = 0;
        switch (operation) {
            case VSOCK_REQUEST: op = 1; break;
            case VSOCK_RESPONSE: op = 2; break;
            case VSOCK_RESET: op = 3; break;
            case VSOCK_SHUTDOWN: op = 4; flags = 3; break;
            case VSOCK_SHUTDOWN_RECEIVE: op = 4; flags = 1; break;
            case VSOCK_SHUTDOWN_SEND: op = 4; flags = 2; break;
            case VSOCK_PAYLOAD: op = 5; break;
            case VSOCK_CREDIT_UPDATE: op = 6; break;
            case VSOCK_CREDIT_REQUEST: op = 7; break;
            default: return false;
        }
        return true;
    }
};
static_assert(sizeof(Wire) == 44, "VirtIO socket header");
