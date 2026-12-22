# Changelog

Har release ki entry `publish` script yahan add karti hai.

## v1.1 - 2026-08-07
- Windows + Mac launcher scripts (setup / start-local / update / publish)
- start-live: desktop app hone ki wajah se applicable nahi (script explain karti hai)
- Electron galat-platform binary ka auto-fix (Mac<->Windows folder copy case)

## v1.2 - 2026-08-07
- Naya folder structure: windows/ , mac/ , app/ (main files ab app/ ke andar)
- start-live scripts aur cloudflare config hataye (desktop app par apply nahi hote)
- Purane run_app.bat / run_app_mac.command hataye (windows/ aur mac/ folders unki jagah)

## v1.4 - 2026-08-08
- CPU / GPU / RAM usage widget UI se hataya

## v1.5 - 2026-08-13
- Fix: CapCut me clips move karne par ajeeb zoom in/out hone waala issue
  - Saare cuts ab CapCut ke frame grid par snap hote hain (SRT ms-precision se sub-frame misalignment hatayi)
  - Project duration ab frame-aligned round-up hoti hai
  - Speed materials ko bina zaroorat rewrite karna band (old-version behavior)
  - Save par CapCut ke stale template*.tmp recovery caches side me rename hote hain (purani timeline resurrect nahi hoti)

## v1.6 - 2026-08-13
- Mac: save ab bilkul purane (proven-working) version jaisa - sirf root draft file
  likhi jaati hai (na Timelines copy, na duration mutation). Mac CapCut me scale
  apne aap badalne waala issue isi se aa raha tha.
- Windows par naya save behavior hi rehta hai (wahan zaroori hai).
