# LEGO WeDo 2.0 Thai Web App Implementation Plan

**Spec:** [2026-12-15-wedo2-webapp-design.md](../specs/2026-12-15-wedo2-webapp-design.md)

- [x] Step 1: Project scaffolding (`package.json`, `.nojekyll`, `vercel.json`, `manifest.json`, `assets/icon.svg`, `scripts/serve.js`)
- [x] Step 2: LEGO WeDo 2.0 BLE protocol encoder/decoder & write queue (`js/protocol.js`, `tests/protocol.test.js`)
- [x] Step 3: BLE driver, Simulator Hub, and HubController (`js/wedo-ble.js`, `js/simulator.js`, `tests/simulator.test.js`)
- [x] Step 4: Block execution engine and primary-school starter lessons (`js/engine.js`, `js/lessons.js`, `tests/engine.test.js`)
- [x] Step 5: Touch-first Thai UI (`index.html`, `css/style.css`, `js/remote.js`, `js/blocks.js`, `js/app.js`, `README.md`)
- [x] Step 6: Unit test verification (`npm test`) and browser end-to-end verification at iPad landscape (`1024x768`)
