# Memory Pearl Loader

A web page that resizes photos and videos so they play on a MemoryPearl 2.0 ornament. It runs in the browser on an iPhone or a computer. Files are converted on the device and never uploaded.

**Use it:** https://robleavenworth.github.io/memory-pearl-loader/

This is an independent tool. It isn't made or endorsed by MemoryPearl.

## What it makes

- Photos: 480×480 baseline JPEG, upright, whole picture on black.
- Videos: 480×480 MP4 at 30 fps, H.264 Baseline with no reordered frames, stereo AAC.
- Names: on an iPhone, 254 characters long. iPhones add a hidden `._` file beside each saved file, and the Pearl shows "this picture cannot be played" for it. A name this long leaves no room for the hidden one.

In testing, an ordinary H.264 High profile video was followed by the Pearl playing nothing at all. The same clip converted to Baseline plays fine, so the page checks every video and won't save anything else.

## First-time setup

The page walks people through erasing the card, on an iPhone (Files app) or a Mac (Disk Utility), as MS-DOS (FAT) with the name `PEARL`. A web page can't do the erase itself.

The Pearl also plays files in the card's hidden `.Trashes` folder, and can freeze on one. When saving from Chrome, the page puts an empty file with that name on the card so the folder can't be made. Apple's file naming drops a dot at the start of a name, so the page doesn't try this from Safari. On an iPhone, Help covers deleting and starting fresh instead.

## Needs

- iPhone or iPad: iOS 26 or later, with a USB-C port. Tested on an iPhone 16 Pro.
- Mac or Windows: Chrome or Edge, which can save straight to the Pearl. The card should be named `PEARL`.

## Credits

- Video conversion: [Mediabunny](https://mediabunny.dev) 1.66.7, MPL-2.0 (license in `vendor/`).
- Sample photos, all CC0 from StockSnap: balloons by Snapwire, puppy by Freestocks.org, lake by Jeff Hollett, snow by Ian Schneider.
