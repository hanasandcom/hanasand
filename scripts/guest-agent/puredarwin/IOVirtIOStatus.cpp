// Minimal VirtIO console multiport support for the named LXD status channel.
#include "IOVirtIOTransport.h"
#include <IOKit/IOTimerEventSource.h>
#include <IOKit/IOWorkLoop.h>
#include <sys/sysctl.h>

static int heartbeat;
SYSCTL_INT(_machdep, OID_AUTO, lxd_heartbeat, CTLFLAG_RW | CTLFLAG_LOCKED,
           &heartbeat, 0, "LXD agent heartbeat sequence");

class IOVirtIOStatus : public IOService {
    OSDeclareDefaultStructors(IOVirtIOStatus)
    struct Control { uint32_t id; uint16_t event, value; };
    enum { MaxPorts = 8, Count = 2 * MaxPorts + 2, Depth = 16, Size = 128 };
    IOVirtIOTransport transport;
    VirtQueue queues[Count] = {};
    IOBufferMemoryDescriptor *pages[Count] = {};
    IOTimerEventSource *timer = nullptr;
    IOPCIDevice *pci = nullptr;
    uint32_t ports = 0, selected = UINT32_MAX;
    int previous = 0;
    unsigned age = 100;
    bool published = false, online = false;

    bool postBuffer(unsigned q, const void *data, uint32_t size) {
        auto queue = &queues[q];
        uint16_t id;
        if (data) {
            while (transport.pollForCompletion(queue,0,nullptr,&id)) {
                if (id >= queue->queueSize) return false;
                transport.freeDescChain(queue,id);
            }
        }
        if (!queue->numFree || size > Size) return false;
        unsigned offset = Size * queue->freeHead;
        if (data) memcpy(static_cast<uint8_t *>(pages[q]->getBytesNoCopy())+offset,data,size);
        VirtIOChainEntry entry = {pages[q]->getPhysicalAddress()+offset,size,!data,false};
        if (transport.addDescChainFree(queue,&entry,1)<0) return false;
        if (data) transport.notify(queue);
        return true;
    }
    void control(uint32_t port, uint16_t event) {
        Control c{port,event,1};
        postBuffer(3,&c,sizeof(c));
    }
    void handle(Control *c, unsigned size) {
        if (size < sizeof(Control) || size > Size || c->id >= ports) return;
        if (c->event == 1) control(c->id,3); // PORT_ADD -> PORT_READY
        if (c->event == 2 && selected == c->id) {
            selected = UINT32_MAX;
            online = false;
        }
        if (c->event != 7) return;
        const char name[] = "com.canonical.lxd";
        unsigned n = size - sizeof(Control);
        const char *s = reinterpret_cast<const char *>(c+1);
        if (n && s[n-1]==0) --n;
        if (n == sizeof(name)-1 && !memcmp(s,name,n)) {
            selected = c->id;
            control(selected,6); // PORT_OPEN
        }
    }
    static void tick(OSObject *owner, IOTimerEventSource *source) {
        static_cast<IOVirtIOStatus *>(owner)->poll();
        source->setTimeoutMS(100);
    }
    void poll() {
        uint16_t id;
        uint32_t len;
        auto q = &queues[2];
        for (unsigned i=0;i<Depth && transport.pollForCompletion(q,0,&len,&id);++i) {
            if (id >= q->queueSize) return;
            auto data = static_cast<uint8_t *>(pages[2]->getBytesNoCopy())+id*Size;
            handle(reinterpret_cast<Control *>(data),len);
            transport.freeDescChain(q,id);
            postBuffer(2,nullptr,Size);
            transport.notify(q);
        }
        if (selected >= ports) return;
        unsigned tx = selected ? 3 + 2*selected : 1;
        int current = __atomic_load_n(&heartbeat,__ATOMIC_RELAXED);
        if (current != previous) {
            if (postBuffer(tx,"STARTED\n",8)) {
                previous=current;
                age=0;
                online=true;
            }
        } else if (online && ++age >= 100 && postBuffer(tx,"STOPPED\n",8)) online=false;
    }
    bool setup() {
        if (!transport.attach(pci) || !(transport.deviceFeaturesLow() & 2) ||
            !transport.negotiateFeatures(2) || !transport.deviceConfig()) return false;
        ports = *reinterpret_cast<volatile uint32_t *>(transport.deviceConfig()+4);
        if (!ports) return false;
        if (ports > MaxPorts) ports = MaxPorts;
        for (uint16_t i=0;i<2*ports+2;++i) {
            if (!transport.initQueue(&queues[i],i,Depth)) return false;
            transport.enableFreeList(&queues[i]);
            pages[i] = IOBufferMemoryDescriptor::inTaskWithPhysicalMask(kernel_task,
                kIODirectionInOut|kIOMemoryPhysicallyContiguous,Size*Depth,0xffffffffULL);
            if (!pages[i]) return false;
        }
        for (unsigned i=0;i<queues[2].queueSize;++i) postBuffer(2,nullptr,Size);
        timer=IOTimerEventSource::timerEventSource(this,tick);
        if (!timer || !getWorkLoop() || getWorkLoop()->addEventSource(timer)) return false;
        transport.setDriverOk();
        transport.notify(&queues[2]);
        control(0,0); // DEVICE_READY
        sysctl_register_oid(&sysctl__machdep_lxd_heartbeat);
        published=true;
        timer->setTimeoutMS(100);
        return true;
    }
    void cleanup() {
        if (timer) {
            timer->cancelTimeout();
            if (timer->getWorkLoop()) timer->getWorkLoop()->removeEventSource(timer);
            timer->release();
            timer=nullptr;
        }
        if (published) sysctl_unregister_oid(&sysctl__machdep_lxd_heartbeat);
        published=false;
        transport.detach();
        for (auto &q: queues) transport.freeQueue(&q);
        for (auto &p: pages) { if (p) p->release(); p=nullptr; }
        if (pci) pci->close(this);
        pci=nullptr;
    }
public:
    bool start(IOService *provider) override {
        if (!IOService::start(provider)) return false;
        auto dev=OSDynamicCast(IOPCIDevice,provider);
        if (!dev || !dev->open(this)) return false;
        pci=dev;
        pci->configWrite16(kIOPCIConfigCommand,
            pci->configRead16(kIOPCIConfigCommand)|kIOPCICommandInterruptDisable);
        if (!setup()) { cleanup(); return false; }
        registerService();
        return true;
    }
    void stop(IOService *provider) override {cleanup();IOService::stop(provider);}
};
OSDefineMetaClassAndStructors(IOVirtIOStatus,IOService)
