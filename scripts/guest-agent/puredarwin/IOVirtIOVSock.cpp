#include "IOVirtIOTransport.h"
#include <IOKit/IOTimerEventSource.h>
#include <IOKit/IOWorkLoop.h>
#include <IOKit/IOLocks.h>
#include <sys/kpi_mbuf.h>
#include <sys/vsock_transport.h>
#include <sys/errno.h>
#include "Wire.h"

class IOVirtIOVSock : public IOService {
    OSDeclareDefaultStructors(IOVirtIOVSock)
    enum { RX, TX, EVENT, Count = 32, Capacity = sizeof(Wire) + 65536 };
    IOVirtIOTransport device;
    VirtQueue queues[3] = {};
    IOBufferMemoryDescriptor *buffers[3][Count] = {};
    IOTimerEventSource *timer = nullptr;
    IOPCIDevice *pci = nullptr;
    IOLock *lock = nullptr;
    vsock_transport transport = {};
    bool registered = false;
    uint32_t cid = 0;

    static int getCID(void *p, uint32_t *out) {
        *out = static_cast<IOVirtIOVSock *>(p)->cid;
        return 0;
    }
    // The PCI device can receive host traffic before XNU initializes its
    // protocol locks. The first socket attach runs after common_vsock_init.
    bool protocolReady = false;
    static int attached(void *p) {
        __atomic_store_n(&static_cast<IOVirtIOVSock *>(p)->protocolReady, true, __ATOMIC_RELEASE);
        return 0;
    }
    static int socketChange(void *) { return 0; }

    static int send(void *p, vsock_address src, vsock_address dst,
                    vsock_operation op, uint32_t credit, uint32_t forwarded, mbuf_t m) {
        auto self = static_cast<IOVirtIOVSock *>(p);
        IOLockLock(self->lock);
        int error = self->transmit(src, dst, op, credit, forwarded, m);
        IOLockUnlock(self->lock);
        if (m) mbuf_freem_list(m);
        return error;
    }

    int transmit(vsock_address src, vsock_address dst, vsock_operation op,
                 uint32_t credit, uint32_t forwarded, mbuf_t m) {
        auto &q = queues[TX];
        uint16_t id;
        while (device.pollForCompletion(&q, 0, nullptr, &id)) {
            if (id >= q.queueSize) return EIO;
            device.freeDescChain(&q, id);
        }
        if (!q.numFree) return ENOBUFS;
        if (dst.cid != 2) return EHOSTUNREACH;
        size_t len = 0;
        for (auto part = m; part; part = mbuf_next(part)) {
            if (mbuf_len(part) > 65536 - len) return EMSGSIZE;
            len += mbuf_len(part);
        }
        auto buffer = buffers[TX][q.freeHead];
        auto h = static_cast<Wire *>(buffer->getBytesNoCopy());
        *h = {cid, dst.cid, src.port, dst.port, uint32_t(len), 1, 0, 0, credit, forwarded};
        if (!h->encode(op)) return EINVAL;
        if (len && mbuf_copydata(m, 0, len, h + 1)) return EIO;
        VirtIOChainEntry entry = {buffer->getPhysicalAddress(), uint32_t(sizeof(Wire)+len), false, false};
        if (device.addDescChainFree(&q, &entry, 1) < 0) return ENOBUFS;
        device.notify(&q);
        return 0;
    }

    void receive(Wire *h, uint32_t bytes) {
        if (!__atomic_load_n(&protocolReady, __ATOMIC_ACQUIRE)) return;
        vsock_operation op;
        if (!h->decode(bytes, cid, op)) return;
        mbuf_t m = nullptr;
        if (h->length) {
            if (mbuf_allocpacket(MBUF_DONTWAIT, h->length, nullptr, &m)) return;
            if (mbuf_copyback(m, 0, h->length, h + 1, MBUF_DONTWAIT)) {
                mbuf_freem(m);
                return;
            }
            mbuf_pkthdr_setlen(m, h->length);
        }
        vsock_put_message({2,h->sport}, {cid,h->dport}, op, h->credit, h->forwarded,
                          m, VSOCK_PROTO_STANDARD);
    }

    void post(unsigned index) {
        auto &q = queues[index];
        auto buffer = buffers[index][q.freeHead];
        VirtIOChainEntry entry = {buffer->getPhysicalAddress(), uint32_t(buffer->getLength()), true, false};
        device.addDescChainFree(&q, &entry, 1);
    }

    static void tick(OSObject *owner, IOTimerEventSource *source) {
        auto self = static_cast<IOVirtIOVSock *>(owner);
        self->drain(EVENT);
        self->drain(RX);
        source->setTimeoutMS(5);
    }

    void drain(unsigned index) {
        auto &q = queues[index];
        unsigned completed = 0;
        uint16_t id;
        uint32_t bytes;
        while (completed < q.queueSize && device.pollForCompletion(&q, 0, &bytes, &id)) {
            if (id >= q.queueSize) break;
            auto data = buffers[index][id]->getBytesNoCopy();
            if (index == RX) receive(static_cast<Wire *>(data), bytes);
            else if (bytes == 4 && !*static_cast<uint32_t *>(data)) {
                cid = *reinterpret_cast<volatile uint32_t *>(device.deviceConfig());
                if (__atomic_load_n(&protocolReady, __ATOMIC_ACQUIRE)) vsock_reset_transport(&transport);
            }
            device.freeDescChain(&q, id);
            post(index);
            ++completed;
        }
        if (completed) device.notify(&q);
    }

    bool setup() {
        lock = IOLockAlloc();
        if (!lock || !device.attach(pci) || !device.negotiateFeatures(0) ||
            !device.deviceConfig()) return false;
        cid = *reinterpret_cast<volatile uint32_t *>(device.deviceConfig());
        if (cid < 3 || cid == UINT32_MAX) return false;
        for (uint16_t i = 0; i < 3; ++i) {
            auto &q = queues[i];
            if (!device.initQueue(&q, i, Count)) return false;
            device.enableFreeList(&q);
            for (unsigned j = 0; j < q.queueSize; ++j) {
                buffers[i][j] = IOBufferMemoryDescriptor::inTaskWithPhysicalMask(
                    kernel_task, kIODirectionInOut | kIOMemoryPhysicallyContiguous,
                    i == EVENT ? 4 : Capacity, 0xffffffffULL);
                if (!buffers[i][j]) return false;
            }
            if (i != TX) for (unsigned j = 0; j < q.queueSize; ++j) post(i);
        }
        timer = IOTimerEventSource::timerEventSource(this, tick);
        if (!timer || !getWorkLoop() || getWorkLoop()->addEventSource(timer)) return false;
        device.setDriverOk();
        device.notify(&queues[RX]);
        device.notify(&queues[EVENT]);
        transport = {VSOCK_PROTO_STANDARD, this, getCID, attached, socketChange, send};
        if (vsock_add_transport(&transport)) return false;
        registered = true;
        timer->setTimeoutMS(5);
        return true;
    }

    void cleanup() {
        if (timer) {
            timer->cancelTimeout();
            if (timer->getWorkLoop()) timer->getWorkLoop()->removeEventSource(timer);
            timer->release();
            timer = nullptr;
        }
        if (registered) {
            if (__atomic_load_n(&protocolReady, __ATOMIC_ACQUIRE)) vsock_reset_transport(&transport);
            vsock_remove_transport(&transport);
            registered = false;
        }
        device.detach();
        for (auto &q : queues) device.freeQueue(&q);
        for (auto &row : buffers) for (auto &buf : row) {
            if (buf) buf->release();
            buf = nullptr;
        }
        if (lock) IOLockFree(lock);
        lock = nullptr;
        if (pci) pci->close(this);
        pci = nullptr;
    }

public:
    bool start(IOService *provider) override {
        if (!IOService::start(provider)) return false;
        auto dev = OSDynamicCast(IOPCIDevice, provider);
        if (!dev || !dev->open(this)) return false;
        pci = dev;
        pci->configWrite16(kIOPCIConfigCommand,
            pci->configRead16(kIOPCIConfigCommand) | kIOPCICommandInterruptDisable);
        if (!setup()) {
            cleanup();
            return false;
        }
        registerService();
        return true;
    }
    void stop(IOService *provider) override {
        cleanup();
        IOService::stop(provider);
    }
};
OSDefineMetaClassAndStructors(IOVirtIOVSock, IOService)
