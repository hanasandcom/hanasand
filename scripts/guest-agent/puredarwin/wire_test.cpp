#include <cassert>
enum vsock_operation {
    VSOCK_REQUEST, VSOCK_RESPONSE, VSOCK_PAYLOAD, VSOCK_SHUTDOWN,
    VSOCK_SHUTDOWN_RECEIVE, VSOCK_SHUTDOWN_SEND, VSOCK_RESET,
    VSOCK_CREDIT_UPDATE, VSOCK_CREDIT_REQUEST
};
#include "Wire.h"

int main() {
    Wire packet{2, 10, 100, 200, 0, 1, 0, 0, 4096, 0};
    vsock_operation decoded;
    int ops[] = {1,2,5,4,4,4,3,6,7};
    for (int i = 0; i < 9; ++i) {
        assert(packet.encode(vsock_operation(i)));
        assert(packet.op == ops[i]);
        assert(packet.decode(44,10,decoded) && int(decoded) == i);
        assert(!packet.decode(43,10,decoded));
        assert(!packet.decode(44,11,decoded));
        assert(!packet.decode(45,10,decoded));
    }
    packet.length = 65536;
    assert(!packet.decode(65580,10,decoded));
    packet.encode(VSOCK_PAYLOAD);
    assert(packet.decode(65580,10,decoded));
    packet.length++;
    assert(!packet.decode(65581,10,decoded));
    packet.length = 0;
    packet.source = 9;
    assert(!packet.decode(44,10,decoded));
    packet.source = 2;
    packet.op = 4;
    packet.flags = 8;
    assert(!packet.decode(44,10,decoded));
}
