#!/bin/sh
# Run in the Argon SDK guest with Dock/main.m and the adjacent headers
# PDDesktopPicture.h, PDMenuServer.h, PDKeyCatcher.h and PDBackdrop.h.
set -eu
sed -e 's/#define BAR_R 16/#define BAR_R 23/' \
    -e 's/0, -4);/0, -2);/' -e 's/alpha:0.018/alpha:0.011/' \
    -e 's/BOOL dark = .*_isDark\];/BOOL dark = YES;/' \
    -e 's/alpha:dark ? 0.15 : 0.4/alpha:0.21/' \
    -e 's/40 \/ 255.0 green:40 \/ 255.0 blue:42 \/ 255.0 alpha:0.35/0.052 green:0.056 blue:0.064 alpha:0.82/' \
    -e 's/fixed |= item->path != nil/fixed |= ([item->path isEqualToString:@"\/Applications\/Chrome.app"] \&\& [app isEqualToString:@"\/Applications\/Google Chrome.app"]) || item->path != nil/' \
    -e 's/item->executable = \[\[\[bundle executablePath/item->executable = [app isEqualToString:@"\/Applications\/Chrome.app"] ? @"Google Chrome" : [[[bundle executablePath/' \
    main.m > DockTheme.m
grep -q 'blue:0.064' DockTheme.m
clang -O2 -fblocks -I. DockTheme.m -framework AppKit -framework Foundation \
    -framework CoreFoundation -framework CoreGraphics -lobjc -o Dock
