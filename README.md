# SRK ECC

**AI agents, skills and code checks on your Android phone, Windows 11 PC and the web.**
By Dr. M. Rajkumar, ShazVerse Technologies. Built on [ECC](https://github.com/affaan-m/ECC) by Affaan Mustafa and contributors (MIT).

| Screen | What it does |
|---|---|
| **Home** | Type what you want and it finds the right agent, or pick one of 8 ready teams |
| **Library** | 72 agents, 328 skills, 99 commands and 22 rule sets, searchable offline |
| **My kit** | Choose items, save one zip, install it into Claude Code on Windows |
| **Scan** | Finds leaked keys, unsafe AI-tool settings, hidden instructions and risky code, on the device |

Agents run on **Google Gemini** with your own free key ([get one](https://aistudio.google.com/apikey)). The key stays on the device. Library, kit and scan need no key.

## Not the same as ECC inside Claude Code
Agents here read what you attach; they do not run commands or edit your project. ECC's hooks need the full plugin on a PC (commands are on the My kit screen).

## Install
Each push to `main` builds `SRK-ECC.apk`, `SRK-ECC-Setup.exe` and `SRK-ECC-Web.html` and puts them in **Releases**.

## Develop
```
www/                      the whole app
tools/import-ecc.mjs      refresh the library:  node tools/import-ecc.mjs /path/to/ecc
tools/build-web.mjs       one-file web version
android/  electron/       phone and Windows shells
npm test                  core tests
python3 tests/ui_test.py  screen tests
```

## Licences
ECC content is MIT, except items that state their own licence (shown on each item). `osint-investigation` is not included.
