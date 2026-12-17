/**
 * Main Application Entry Point for LEGO WeDo 2.0 Thai Web App.
 * Coordinates Mode Switching, BLE Connection, Simulator Hub Panel, Remote Mode, and Block Coding Mode.
 */
import { TILT_STATES, getColorByIndex } from './protocol.js';
import { HubController } from './simulator.js';
import { ProgramEngine } from './engine.js';
import { RemoteController } from './remote.js';
import { BlockWorkspace } from './blocks.js';

const hub = new HubController();
hub.installAudioUnlock();
let currentMode = 'coding'; // 'coding' | 'remote'
let toastTimer = null;

const els = {
  tabRemote: document.getElementById('tab-remote'),
  tabCoding: document.getElementById('tab-coding'),
  viewRemote: document.getElementById('view-remote'),
  viewCoding: document.getElementById('view-coding'),
  btnMute: document.getElementById('btn-mute'),
  btnGuide: document.getElementById('btn-guide'),
  btnConnect: document.getElementById('btn-connect'),
  btnConnectText: document.getElementById('btn-connect-text'),
  bleNotice: document.getElementById('ble-notice'),
  btnNoticeGuide: document.getElementById('btn-notice-guide'),
  btnNoticeClose: document.getElementById('btn-notice-close'),

  // Right-side Hub Status & Simulator Panel
  hubModeBadge: document.getElementById('hub-mode-badge'),
  hubModeText: document.getElementById('hub-mode-text'),
  hubBatteryBadge: document.getElementById('hub-battery-badge'),
  hubNameText: document.getElementById('hub-name-text'),
  hubLedName: document.getElementById('hub-led-name'),
  svgLed: document.getElementById('svg-hub-led'),
  svgLedGlow: document.getElementById('svg-hub-led-glow'),
  svgHubButton: document.getElementById('svg-hub-button'),
  gearSvg: document.getElementById('motor-gear-svg'),
  motorStatusText: document.getElementById('motor-status-text'),
  btnInvertMotor: document.getElementById('btn-invert-motor'),
  port1Chip: document.getElementById('port1-chip'),
  port2Chip: document.getElementById('port2-chip'),
  portHintText: document.getElementById('port-hint-text'),

  distanceValueText: document.getElementById('distance-value-text'),
  distanceBarFill: document.getElementById('distance-bar-fill'),
  simDistanceControl: document.getElementById('sim-distance-control'),
  simDistanceSlider: document.getElementById('sim-distance-slider'),

  deviceAudioCard: document.getElementById('device-audio-card'),
  deviceAudioEq: document.getElementById('device-audio-eq'),
  deviceAudioLabel: document.getElementById('device-audio-label'),
  toggleSfx: document.getElementById('toggle-sfx'),
  toggleMotorHum: document.getElementById('toggle-motor-hum'),

  tiltValueText: document.getElementById('tilt-value-text'),
  simTiltControl: document.getElementById('sim-tilt-control'),
  soundLevelText: document.getElementById('sound-level-text'),
  soundLevelFill: document.getElementById('sound-level-fill'),
  btnMicToggle: document.getElementById('btn-mic-toggle'),
  simSoundControl: document.getElementById('sim-sound-control'),
  simSoundSlider: document.getElementById('sim-sound-slider'),
  toast: document.getElementById('toast'),
};

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 3000);
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('hidden');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

// Wire modal close buttons and backdrop clicks
document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
});
document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.add('hidden');
  });
});

// Initialize Program Engine, Remote Mode, and Block Coding Mode
let blocksWorkspace = null;

const engine = new ProgramEngine(hub, {
  onStateChange: ({ running }) => {
    blocksWorkspace?.setRunningState(running);
  },
  onActiveBlock: (blockId) => {
    blocksWorkspace?.setActiveRunningBlock(blockId);
  },
  onLoopIteration: ({ startId, iteration }) => {
    blocksWorkspace?.triggerLoopPulse(startId, iteration);
  },
  onError: (err) => {
    console.error('[ProgramEngine]', err);
    showToast('⚠️ เกิดข้อผิดพลาดระหว่างรันโปรแกรม');
  },
});

const remote = new RemoteController({
  hub,
  onNotify: showToast,
  onStopProgram: async () => {
    if (engine.isRunning()) {
      await engine.stop();
    }
  },
  onEmergencyStop: async () => {
    await engine.stop();
    await hub.stopAll();
  },
});

blocksWorkspace = new BlockWorkspace({
  engine,
  hub,
  onNotify: showToast,
  openModal,
  closeModal,
});

// Diagnostic BLE log panel
const logEls = {
  output: document.getElementById('debug-log-output'),
  copy: document.getElementById('btn-log-copy'),
  clear: document.getElementById('btn-log-clear'),
};
let logLines = [];

function formatLogEntry(entry) {
  const t = new Date(entry.at).toISOString().slice(11, 23);
  return `${t} ${entry.kind.padEnd(4)} ${entry.message}`;
}

function renderLog() {
  if (!logEls.output) return;
  logEls.output.textContent = logLines.length ? logLines.join('\n') : 'ยังไม่มีข้อมูล – เชื่อมต่อฮับแล้วลองกดปุ่มมอเตอร์';
  logEls.output.scrollTop = logEls.output.scrollHeight;
}

hub.on('log', (entry) => {
  logLines.push(formatLogEntry(entry));
  if (logLines.length > 300) logLines.shift();
  renderLog();
});
logEls.clear?.addEventListener('click', () => {
  logLines = [];
  renderLog();
});
logEls.copy?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(logLines.join('\n'));
    showToast('📋 คัดลอกบันทึกแล้ว');
  } catch {
    showToast('⚠️ คัดลอกไม่ได้ กดค้างที่ข้อความเพื่อเลือกคัดลอกเอง');
  }
});

function sendRawHex(text) {
  const bytes = text
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((h) => parseInt(h, 16));
  if (bytes.length < 2 || bytes.some((b) => Number.isNaN(b) || b < 0 || b > 255)) {
    showToast('⚠️ รูปแบบ hex ไม่ถูกต้อง เช่น 01 01 01 4d');
    return;
  }
  if (!hub.isConnected()) {
    showToast('⚠️ ต้องเชื่อมต่อฮับจริงก่อน');
    return;
  }
  hub.sendRaw(bytes);
}
document.querySelectorAll('#debug-raw-presets [data-raw]').forEach((btn) => {
  btn.addEventListener('click', () => sendRawHex(btn.dataset.raw));
});
const minPowerInput = document.getElementById('debug-min-power');
const minPowerVal = document.getElementById('debug-min-power-val');
if (minPowerInput) {
  const saved = Number(localStorage.getItem('wedo2_motor_min_power'));
  if (saved >= 30 && saved <= 100) {
    minPowerInput.value = String(saved);
    hub.setMotorMinPower(saved);
  }
  minPowerVal.textContent = minPowerInput.value;
  minPowerInput.addEventListener('input', () => {
    minPowerVal.textContent = minPowerInput.value;
    hub.setMotorMinPower(Number(minPowerInput.value));
    localStorage.setItem('wedo2_motor_min_power', minPowerInput.value);
  });
}
document.getElementById('debug-write-mode')?.addEventListener('change', (e) => {
  hub.setWriteMode(e.target.value);
});
document.getElementById('btn-raw-send')?.addEventListener('click', () => {
  sendRawHex(document.getElementById('debug-raw-input').value);
});

// Mode Switching
function setMode(mode) {
  currentMode = mode;
  const isRemote = mode === 'remote';
  els.tabRemote.classList.toggle('active', isRemote);
  els.tabRemote.setAttribute('aria-selected', String(isRemote));
  els.tabCoding.classList.toggle('active', !isRemote);
  els.tabCoding.setAttribute('aria-selected', String(!isRemote));

  els.viewRemote.classList.toggle('hidden', !isRemote);
  els.viewCoding.classList.toggle('hidden', isRemote);

  if (isRemote && engine.isRunning()) {
    engine.stop();
  }
}

els.tabRemote.addEventListener('click', () => setMode('remote'));
els.tabCoding.addEventListener('click', () => setMode('coding'));

// Restore saved motor polarity invert preference (if user mounted motor reversed)
try {
  if (localStorage.getItem('wedo2_motor_inverted') === '1') {
    hub.setMotorInverted(true);
  }
} catch {
  // Ignore storage errors
}

els.btnInvertMotor?.addEventListener('click', () => {
  const next = !hub.getState().motorInverted;
  hub.setMotorInverted(next);
  try {
    localStorage.setItem('wedo2_motor_inverted', next ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
  hub.playUiAction('snap');
  showToast(next ? '⇄ สลับทิศทางการหมุนมอเตอร์แล้ว' : '⇄ ใช้ทิศทางมอเตอร์มาตรฐานแล้ว');
});

// Sound Mute Toggle
els.btnMute.addEventListener('click', () => {
  const nextMuted = !hub.getState().muted;
  hub.setMuted(nextMuted);
  els.btnMute.textContent = nextMuted ? '🔇' : '🔊';
  showToast(nextMuted ? '🔇 ปิดเสียงลำโพงอุปกรณ์แล้ว' : '🔊 เปิดเสียงลำโพงอุปกรณ์แล้ว');
});

// Functional Device Audio Toggles (UI SFX & Motor Hum)
els.toggleSfx?.addEventListener('click', () => {
  const next = !hub.getState().sfxEnabled;
  hub.setSfxEnabled(next);
  if (next) hub.playUiAction('snap');
});

els.toggleMotorHum?.addEventListener('click', () => {
  const next = !hub.getState().motorSoundEnabled;
  hub.setMotorSoundEnabled(next);
  showToast(next ? '⚙️ เปิดเสียงมอเตอร์จำลองบนเครื่องแล้ว' : '⚙️ ปิดเสียงมอเตอร์จำลองแล้ว');
});

// Guide Modal & Browser Notice
els.btnGuide.addEventListener('click', () => openModal('guide-modal'));
els.btnNoticeGuide.addEventListener('click', () => openModal('guide-modal'));
els.btnNoticeClose.addEventListener('click', () => els.bleNotice.classList.add('hidden'));

if (!hub.isBleSupported()) {
  els.bleNotice.classList.remove('hidden');
}

// BLE Connect / Disconnect
els.btnConnect.addEventListener('click', async () => {
  if (hub.isConnected()) {
    await engine.stop();
    await hub.disconnect();
    showToast('🔌 ตัดการเชื่อมต่อ Smarthub แล้ว (กลับสู่โหมดจำลอง)');
    return;
  }

  if (!hub.isBleSupported()) {
    openModal('guide-modal');
    showToast('💡 กรุณาเปิดผ่าน Bluefy (iPad) หรือ Chrome (Android) เพื่อเชื่อม Bluetooth');
    return;
  }

  try {
    els.btnConnect.disabled = true;
    els.btnConnectText.textContent = 'กำลังค้นหา...';
    await hub.connect();
    showToast('🟢 เชื่อมต่อ WeDo 2.0 Smarthub สำเร็จ!');
  } catch (err) {
    if (err?.name === 'NotFoundError') {
      showToast('ยกเลิกการค้นหา Hub แล้ว');
    } else {
      console.error('[BLE Connect Error]', err);
      showToast(`⚠️ เชื่อมต่อไม่สำเร็จ: ${err?.message || 'ลองกดปุ่มเขียวบน Hub แล้วเชื่อมใหม่'}`);
    }
  } finally {
    els.btnConnect.disabled = false;
    renderHubPanel(hub.getState());
  }
});

// Interactive Simulator Controls in Right Panel
els.simDistanceSlider.addEventListener('input', (e) => {
  hub.setSimulatedDistance(Number(e.target.value));
});

els.simTiltControl.querySelectorAll('.tilt-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    hub.setSimulatedTilt(btn.dataset.tilt);
  });
});

// Sound Sensor (Microphone or Manual Slider)
els.simSoundSlider?.addEventListener('input', (e) => {
  hub.setSimulatedSoundLevel(Number(e.target.value));
});
els.btnMicToggle?.addEventListener('click', async () => {
  if (hub.getState().micActive) {
    hub.stopMicSensor();
    showToast('🎤 ปิดไมโครโฟนตรวจจับเสียงแล้ว');
  } else {
    try {
      await hub.startMicSensor();
      showToast('🎤 เปิดไมโครโฟนตรวจจับเสียงแล้ว ลองปรบมือหรือพูดได้เลย!');
    } catch (err) {
      showToast(`⚠️ ${err?.message || 'ไม่สามารถเปิดไมโครโฟนได้ ใช้สไลเดอร์จำลองแทนได้'}`);
    }
  }
});

// Green Hub Button (starts/stops program in coding mode!)
const triggerHubButton = () => {
  hub.pressSimulatedButton();
};
els.svgHubButton.addEventListener('click', triggerHubButton);
els.svgHubButton.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    triggerHubButton();
  }
});

hub.on('buttonPress', () => {
  if (currentMode === 'coding') {
    if (engine.isRunning()) {
      engine.stop();
      showToast('⏹ กดปุ่มบน Hub: หยุดโปรแกรมแล้ว');
    } else {
      blocksWorkspace.runProgram();
      showToast('▶ กดปุ่มบน Hub: เริ่มเล่นโปรแกรม!');
    }
  }
});

hub.on('disconnected', () => {
  engine.stop();
  showToast('⚠️ Smarthub หลุดการเชื่อมต่อ กลับสู่โหมดจำลอง');
});

function formatPortLabel(portNum, type, source = 'sim') {
  if (!type) return `พอร์ต ${portNum}: ว่าง`;
  let base = `พอร์ต ${portNum}: 🔌 อุปกรณ์เชื่อมต่อ`;
  if (type === 'motor') base = `พอร์ต ${portNum}: ⚙️ มอเตอร์`;
  else if (type === 'distance') base = `พอร์ต ${portNum}: 📡 เซนเซอร์ระยะ`;
  else if (type === 'tilt') base = `พอร์ต ${portNum}: 🧭 เซนเซอร์เอียง`;

  if (source === 'sim') return `${base} (จำลอง)`;
  if (source === 'ble') return `${base} (ตรวจพบ)`;
  if (source === 'default') return `${base} (ค่าเริ่มต้น)`;
  if (source === 'manual') return `${base} (ตั้งเอง)`;
  return base;
}

// Allow tapping Port 1 / Port 2 chips to cycle device type manually (and send BLE sensor config!)
const PORT_CYCLE = [null, 'motor', 'distance', 'tilt'];
function bindPortChipToggle(el, portNum) {
  el?.addEventListener('click', async () => {
    const cur = hub.getState().ports[portNum];
    const idx = PORT_CYCLE.indexOf(cur);
    const next = PORT_CYCLE[(idx + 1) % PORT_CYCLE.length];
    await hub.setManualPortType(portNum, next);
    hub.playUiAction('snap');
    showToast(`ตั้งค่า ${formatPortLabel(portNum, next, next ? 'manual' : 'none')}`);
  });
}
bindPortChipToggle(els.port1Chip, 1);
bindPortChipToggle(els.port2Chip, 2);

function renderHubPanel(state) {
  // Connection button & mode badge
  els.btnConnect.classList.toggle('connected', state.connected);
  els.btnConnectText.textContent = state.connected ? 'เชื่อมต่อแล้ว (ตัด)' : 'เชื่อมต่อ Hub';

  els.hubModeBadge.classList.toggle('live', state.connected);
  els.hubModeText.textContent = state.connected ? 'เชื่อมต่อ Hub จริงแล้ว' : 'โหมดจำลอง (Simulator)';
  els.hubBatteryBadge.textContent = state.battery != null ? `🔋 ${state.battery}%` : '🔋 --%';
  els.hubNameText.textContent = state.hubName;

  // LED color in SVG
  const led = getColorByIndex(state.ledColor);
  els.svgLed.setAttribute('fill', led.hex);
  els.svgLedGlow.setAttribute('fill', led.hex);
  els.svgLedGlow.setAttribute('opacity', led.index === 0 ? '0' : '0.35');
  els.hubLedName.textContent = led.index === 0 ? 'ไฟ: ปิด' : `ไฟ: ${led.name}`;

  // Motor Gear visual
  const activeMotor = state.motors[1].direction !== 'stop' ? state.motors[1] : state.motors[2];
  els.gearSvg.classList.remove('spin-cw', 'spin-ccw');
  if (activeMotor.direction === 'cw' || activeMotor.direction === 'ccw') {
    const durSec = Math.max(0.28, 2.2 - activeMotor.speed * 0.19).toFixed(2);
    els.gearSvg.style.setProperty('--spin-dur', `${durSec}s`);
    els.gearSvg.classList.add(activeMotor.direction === 'cw' ? 'spin-cw' : 'spin-ccw');
    const dirLabel = activeMotor.direction === 'cw' ? 'หมุนขวา ⟳' : 'หมุนซ้าย ⟲';
    els.motorStatusText.textContent = `${dirLabel} (เร็ว ${activeMotor.speed})`;
  } else {
    els.motorStatusText.textContent = 'มอเตอร์: หยุดนิ่ง';
  }

  if (els.btnInvertMotor) {
    els.btnInvertMotor.classList.toggle('active', state.motorInverted);
    els.btnInvertMotor.setAttribute('aria-pressed', String(state.motorInverted));
    els.btnInvertMotor.textContent = state.motorInverted ? '⇄ สลับทิศแล้ว' : '⇄ ทิศปกติ';
  }

  // Device Audio Status & Equalizer
  if (els.deviceAudioCard && els.deviceAudioLabel && els.deviceAudioEq) {
    const motorRunning = activeMotor.direction !== 'stop' && state.motorSoundEnabled && !state.muted;
    const isPlayingSound = !state.muted && (Boolean(state.activeSoundLabel) || motorRunning);

    els.deviceAudioCard.classList.toggle('playing', isPlayingSound);
    els.deviceAudioEq.classList.toggle('active', isPlayingSound);

    if (state.muted) {
      els.deviceAudioLabel.textContent = '🔇 ปิดเสียงลำโพงเครื่องอยู่';
    } else if (state.activeSoundLabel) {
      els.deviceAudioLabel.textContent = `กำลังเล่น: ${state.activeSoundLabel}`;
    } else if (motorRunning) {
      els.deviceAudioLabel.textContent = `⚙️ กำลังเล่นเสียงมอเตอร์ (ระดับ ${activeMotor.speed})`;
    } else {
      els.deviceAudioLabel.textContent = '🔊 ลำโพงเครื่อง: พร้อมเล่นเสียง';
    }
  }

  if (els.toggleSfx) {
    els.toggleSfx.classList.toggle('active', state.sfxEnabled && !state.muted);
    els.toggleSfx.setAttribute('aria-pressed', String(state.sfxEnabled));
  }
  if (els.toggleMotorHum) {
    els.toggleMotorHum.classList.toggle('active', state.motorSoundEnabled && !state.muted);
    els.toggleMotorHum.setAttribute('aria-pressed', String(state.motorSoundEnabled));
  }

  // Ports
  els.port1Chip.textContent = formatPortLabel(1, state.ports[1], state.portSources?.[1]);
  els.port2Chip.textContent = formatPortLabel(2, state.ports[2], state.portSources?.[2]);
  els.port1Chip.classList.toggle('attached', Boolean(state.ports[1]));
  els.port2Chip.classList.toggle('attached', Boolean(state.ports[2]));
  if (els.portHintText) {
    els.portHintText.classList.toggle('hidden', !state.connected);
  }

  // Distance Sensor
  els.distanceValueText.textContent = `${state.distance} / 10`;
  els.distanceBarFill.style.width = `${state.distance * 10}%`;
  els.simDistanceSlider.value = String(state.distance);
  els.simDistanceControl.classList.toggle('hidden', state.connected);

  // Tilt Sensor
  const tiltInfo = TILT_STATES[state.tilt] || TILT_STATES.flat;
  els.tiltValueText.textContent = `${tiltInfo.icon} ${tiltInfo.label}`;
  els.simTiltControl.classList.toggle('hidden', state.connected);
  els.simTiltControl.querySelectorAll('.tilt-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tilt === state.tilt);
  });

  // Sound Sensor (Device Microphone / Simulator)
  const sndLevel = state.soundLevel ?? 0;
  if (els.soundLevelText) els.soundLevelText.textContent = `${sndLevel} / 10`;
  if (els.soundLevelFill) els.soundLevelFill.style.width = `${sndLevel * 10}%`;
  if (els.simSoundSlider && !state.micActive) els.simSoundSlider.value = String(sndLevel);
  if (els.simSoundControl) els.simSoundControl.classList.toggle('hidden', Boolean(state.micActive));
  if (els.btnMicToggle) {
    els.btnMicToggle.classList.toggle('active', Boolean(state.micActive));
    els.btnMicToggle.setAttribute('aria-pressed', String(Boolean(state.micActive)));
    els.btnMicToggle.textContent = state.micActive ? '🔴 กำลังฟังเสียง (แตะปิด)' : '🎤 เปิดไมค์ตรวจจับเสียง';
  }

  // Sync remote mode active highlights
  remote.syncState(state);
}

hub.on('state', renderHubPanel);
renderHubPanel(hub.getState());
