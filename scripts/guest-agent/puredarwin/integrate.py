"""Run from a clean PureDarwin 88ed6a60 checkout."""
import pathlib
import plistlib
import shutil

Path = pathlib.Path
root = Path('src/Kernel/Extensions')
target = root / 'VirtIO/IOVirtIOVSock'
target.mkdir(exist_ok=True)
for name in ('IOVirtIOVSock.cpp', 'Wire.h', 'IOVirtIOStatus.cpp'):
    shutil.copy(Path(__file__).with_name(name), target / name)
info = (target.parent / 'IOVirtIONet/Info.plist').read_text().replace('IOVirtIONet','IOVirtIOVSock')
props = plistlib.loads(info.encode())
del props['OSBundleLibraries']['com.apple.iokit.IONetworkingFamily']
for personality in props['IOKitPersonalities'].values():
    personality['IOPCIPrimaryMatch'] = '0x10531af4 0x10121af4'
props['IOKitPersonalities']['IOVirtIOStatus'] = dict(
    next(iter(props['IOKitPersonalities'].values())),
    IOClass='IOVirtIOStatus', IOPCIPrimaryMatch='0x10431af4 0x10031af4')
(target / 'Info.plist').write_bytes(plistlib.dumps(props))
(target / 'CMakeLists.txt').write_text("""add_kext_bundle(IOVirtIOVSock.kext INFO_PLIST Info.plist KERNEL_PRIVATE
    BUNDLE_IDENTIFIER org.puredarwin.driver.IOVirtIOVSock BUNDLE_VERSION 1.0.0)
set_property(TARGET IOVirtIOVSock.kext PROPERTY OUTPUT_NAME IOVirtIOVSock)
target_sources(IOVirtIOVSock.kext PRIVATE IOVirtIOVSock.cpp IOVirtIOStatus.cpp)
target_include_directories(IOVirtIOVSock.kext PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/../../Platform/IOPCIFamily/include
    ${CMAKE_CURRENT_SOURCE_DIR}/../IOVirtIOFamily
    ${CMAKE_CURRENT_SOURCE_DIR}/../../../xnu/EXTERNAL_HEADERS)
target_link_libraries(IOVirtIOVSock.kext PRIVATE xnu_kernel_private_headers)
target_compile_definitions(IOVirtIOVSock.kext PRIVATE __PRIVATE_SPI__)
set_property(TARGET IOVirtIOVSock.kext PROPERTY CXX_STANDARD 14)
add_dependencies(IOVirtIOVSock.kext IOVirtIOFamily.kext)
install(TARGETS IOVirtIOVSock.kext DESTINATION System/Library/Extensions COMPONENT BaseSystem)
""")

def append(path, marker, extra):
    path = Path(path)
    text = path.read_text()
    assert marker in text
    if marker + extra not in text:
        path.write_text(text.replace(marker, marker + extra))

append(root/'CMakeLists.txt','add_subdirectory(VirtIO/IOVirtIONet)','\nadd_subdirectory(VirtIO/IOVirtIOVSock)')
append(root/'CMakeLists.txt','IOVirtIONet.kext',' IOVirtIOVSock.kext')
append('nix/lib/kext-groups.nix','IOVirtIONet = "VirtIO";','\n  IOVirtIOVSock = "VirtIO";')
append('nix/lib/kc-kexts.nix','"IOVirtIONet.kext"','\n    "IOVirtIOVSock.kext"')
append('nix/lib/kexts.nix','  { name = "IOVirtIOInput.kext"; dir = "IOVirtIOInput"; headers = [ "IOHIDFamily" "IOPCIFamily" "IOVirtIOFamily" ];\n    arches = x86; kc = x86; }','\n  { name = "IOVirtIOVSock.kext"; dir = "IOVirtIOVSock"; headers = [ "IOPCIFamily" "IOVirtIOFamily" ]; arches = x86; kc = x86; }')
append('nix/image-contents.nix','"IOVirtIONet"',' "IOVirtIOVSock"')
append('nix/system/outputs.nix','iovirtiogpu-kext = kextBuilds.IOVirtIOGPU;', '\n    iovirtiovsock-kext = kextBuilds.IOVirtIOVSock;')
