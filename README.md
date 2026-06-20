# Militants Loot Logger

Militants Loot Logger is a Windows terminal application that watches Albion Online network traffic and records party loot events in a semicolon-delimited `.txt` file. Logs are saved in the same folder as `LootLogger.exe` and can be uploaded to the Militant web app when logging stops.

## Download

Download `LootLogger.exe` from the repository's **Releases** page. Place it in the folder where you want loot logs to be saved, then double-click it. Users do not need to install Node.js, run `npm install`, or use CMD commands.

The download is approximately 90 MB because the executable includes the Node.js runtime and the logger's required npm dependencies.

## Requirements

- Windows x64
- [Npcap](https://npcap.com/) installed with WinPcap API-compatible mode
- Albion Online

## Controls

- `S` — start a loot log and enter its title
- `D` — stop, save, and upload the current log
- `U` — change the upload username
- `R` — restart Albion detection
- `Ctrl+C` — exit

## Building

The executable is built with the maintained `@yao-pkg/pkg` package using enhanced SEA mode. From the `_` directory, run:

```powershell
npm install
npm run build:exe
```

The build produces `LootLogger.exe` in the repository root and embeds the Militant bear icon.
