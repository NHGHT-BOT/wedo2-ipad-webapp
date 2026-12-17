/**
 * Interactive LEGO WeDo 2.0 Simulator & Unified HubController.
 * Always outputs sound on the controlling device (iPad / Android / PC) via DeviceSoundPlayer
 * (even when connected to a physical BLE Smarthub, matching official LEGO WeDo 2.0 behavior).
 */
import { TILT_STATES, clamp, getSoundEffectById } from './protocol.js';
import { WeDoBLEHub } from './wedo-ble.js';
import { DeviceSoundPlayer } from './sound-player.js';

export class WeDoSimulatorHub {
  constructor() {
    this.sound = new DeviceSoundPlayer();
  }

  get muted() {
    return this.sound.muted;
  }

  get lastTone() {
    return this.sound.lastTone;
  }

  get lastEffect() {
    return this.sound.lastEffect;
  }

  installAudioUnlock() {
    this.sound.installAudioUnlock();
  }

  setMuted(muted) {
    this.sound.setMuted(muted);
  }

  setSfxEnabled(enabled) {
    this.sound.setSfxEnabled(enabled);
  }

  setMotorSoundEnabled(enabled) {
    this.sound.setMotorSoundEnabled(enabled);
  }

  async playTone(freqHz, durationMs = 350) {
    return this.sound.playNote(freqHz, durationMs);
  }

  async playEffect(effectId) {
    return this.sound.playEffect(effectId);
  }

  playUiAction(kind) {
    this.sound.playUiAction(kind);
  }

  updateMotorHum(direction, speed) {
    this.sound.updateMotorHum(direction, speed);
  }

  stopTone() {
    this.sound.stopAll();
  }

  hasCustomVoice() {
    return this.sound.hasRecording();
  }

  async recordCustomVoice(maxDurationMs = 3000) {
    return this.sound.recordCustomVoice(maxDurationMs);
  }

  async startSoundMonitor(onLevel) {
    return this.sound.startSoundMonitor(onLevel);
  }

  stopSoundMonitor() {
    this.sound.stopSoundMonitor();
  }
}

export class HubController {
  constructor({ bleHub = new WeDoBLEHub(), simulator = new WeDoSimulatorHub() } = {}) {
    this.ble = bleHub;
    this.simulator = simulator;
    this.listeners = new Map();
    this._soundLabelTimer = null;

    this.state = {
      connected: false,
      mode: 'simulator', // 'simulator' | 'ble'
      hubName: 'ตัวจำลอง WeDo 2.0',
      battery: 100,
      ledColor: 6, // Green
      motors: {
        1: { direction: 'stop', speed: 0 },
        2: { direction: 'stop', speed: 0 },
      },
      ports: {
        1: 'motor',
        2: 'distance',
      },
      portSources: {
        1: 'sim',
        2: 'sim',
      },
      distance: 6,
      tilt: 'flat',
      soundLevel: 0,
      micActive: false,
      buttonPressed: false,
      muted: false,
      sfxEnabled: true,
      motorSoundEnabled: true,
      motorInverted: false,
      hasCustomVoice: false,
      activeSoundLabel: null,
      lastTone: null,
      lastEffect: null,
    };

    this._bindBleEvents();
  }

  _bindBleEvents() {
    this.ble.on('connected', ({ hubName, battery, ports }) => {
      this.state.connected = true;
      this.state.mode = 'ble';
      this.state.hubName = hubName || 'WeDo 2.0 Smart Hub';
      this.state.battery = battery;
      this.state.ports = { 1: ports?.[1] || 'motor', 2: ports?.[2] || null };
      this.state.portSources = {
        1: ports?.[1] ? 'ble' : 'default',
        2: ports?.[2] ? 'ble' : 'none',
      };
      this.state.ledColor = 6;
      this.simulator.playUiAction?.('connect');
      this._emitState();
    });

    this.ble.on('disconnected', () => {
      this.state.connected = false;
      this.state.mode = 'simulator';
      this.state.hubName = 'ตัวจำลอง WeDo 2.0';
      this.state.battery = 100;
      this.state.ports = { 1: 'motor', 2: 'distance' };
      this.state.portSources = { 1: 'sim', 2: 'sim' };
      this.state.motors = {
        1: { direction: 'stop', speed: 0 },
        2: { direction: 'stop', speed: 0 },
      };
      this.simulator.updateMotorHum?.('stop', 0);
      this._emitState();
      this._emit('disconnected', {});
    });

    this.ble.on('ports', (ports) => {
      for (const p of [1, 2]) {
        if (ports[p]) {
          this.state.ports[p] = ports[p];
          this.state.portSources[p] = 'ble';
        } else if (this.state.portSources[p] === 'ble') {
          // Only clear a port if it was previously detected via BLE (detach event)
          this.state.ports[p] = null;
          this.state.portSources[p] = 'none';
        }
      }
      this._emitState();
    });

    this.ble.on('distance', (val) => {
      this.state.distance = clamp(val, 0, 10);
      this._emitState();
      this._emit('sensor', { kind: 'distance', value: this.state.distance });
    });

    this.ble.on('tilt', (dir) => {
      if (TILT_STATES[dir]) {
        this.state.tilt = dir;
        this._emitState();
        this._emit('sensor', { kind: 'tilt', value: this.state.tilt });
      }
    });

    this.ble.on('log', (entry) => {
      this._emit('log', entry);
    });

    this.ble.on('battery', (pct) => {
      this.state.battery = pct;
      this._emitState();
    });

    this.ble.on('button', (pressed) => {
      this.state.buttonPressed = Boolean(pressed);
      this._emitState();
      if (pressed) {
        this._emit('buttonPress', {});
      }
    });
  }

  installAudioUnlock() {
    this.simulator.installAudioUnlock?.();
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(handler);
    return () => this.listeners.get(event)?.delete(handler);
  }

  _emit(event, payload) {
    const handlers = this.listeners.get(event);
    if (!handlers) return;
    for (const fn of handlers) {
      fn(payload);
    }
  }

  _emitState() {
    this._emit('state', this.getState());
  }

  _flashActiveSoundLabel(label, durationMs) {
    clearTimeout(this._soundLabelTimer);
    this.state.activeSoundLabel = label;
    this._emitState();
    this._soundLabelTimer = setTimeout(() => {
      if (this.state.activeSoundLabel === label) {
        this.state.activeSoundLabel = null;
        this._emitState();
      }
    }, Math.max(300, durationMs));
  }

  getState() {
    return {
      ...this.state,
      motors: {
        1: { ...this.state.motors[1] },
        2: { ...this.state.motors[2] },
      },
      ports: { ...this.state.ports },
      portSources: { ...this.state.portSources },
    };
  }

  setMotorMinPower(value) {
    this.ble.setMotorMinPower(value);
  }

  setWriteMode(mode) {
    this.ble.setWriteMode(mode);
  }

  async sendRaw(bytes) {
    return this.ble.sendRaw(bytes);
  }

  getLogs() {
    return [...(this.ble.logs || [])];
  }

  isBleSupported() {
    return WeDoBLEHub.isSupported();
  }

  isConnected() {
    return this.state.connected;
  }

  async connect() {
    return this.ble.connect();
  }

  async disconnect() {
    return this.ble.disconnect();
  }

  setMuted(muted) {
    this.state.muted = Boolean(muted);
    this.simulator.setMuted(this.state.muted);
    if (this.state.muted) {
      clearTimeout(this._soundLabelTimer);
      this.state.activeSoundLabel = null;
    }
    this._emitState();
  }

  setSfxEnabled(enabled) {
    this.state.sfxEnabled = Boolean(enabled);
    this.simulator.setSfxEnabled?.(this.state.sfxEnabled);
    this._emitState();
  }

  setMotorSoundEnabled(enabled) {
    this.state.motorSoundEnabled = Boolean(enabled);
    this.simulator.setMotorSoundEnabled?.(this.state.motorSoundEnabled);
    if (this.state.motorSoundEnabled) {
      const active = this.state.motors[1].direction !== 'stop' ? this.state.motors[1] : this.state.motors[2];
      this.simulator.updateMotorHum?.(active.direction, active.speed);
    }
    this._emitState();
  }

  playUiAction(kind) {
    this.simulator.playUiAction?.(kind);
  }

  hasCustomVoice() {
    return Boolean(this.simulator.hasCustomVoice?.());
  }

  async recordCustomVoice(maxDurationMs = 3000) {
    const result = await this.simulator.recordCustomVoice(maxDurationMs);
    this.state.hasCustomVoice = true;
    this._emitState();
    return result;
  }

  _resolveVisualPorts(targetPort = 'auto') {
    if (targetPort === 1 || targetPort === '1') return [1];
    if (targetPort === 2 || targetPort === '2') return [2];
    const motorPorts = [1, 2].filter((p) => this.state.ports[p] === 'motor');
    return motorPorts.length > 0 ? motorPorts : [1];
  }

  async setMotor(direction, speed, targetPort = 'auto') {
    const normalizedDir = direction === 'cw' || direction === 'ccw' ? direction : 'stop';
    const normalizedSpeed = normalizedDir === 'stop' ? 0 : clamp(Math.round(speed), 1, 10);

    const ports = this._resolveVisualPorts(targetPort);
    for (const p of ports) {
      this.state.motors[p] = { direction: normalizedDir, speed: normalizedSpeed };
    }
    this.simulator.updateMotorHum?.(normalizedDir, normalizedSpeed);
    this._emitState();

    if (this.state.connected) {
      await this.ble.setMotor(normalizedDir, normalizedSpeed, targetPort);
    }
  }

  setMotorInverted(inverted) {
    this.state.motorInverted = Boolean(inverted);
    this.ble.setMotorInverted?.(this.state.motorInverted);
    this._emitState();

    // If motor is currently running on live BLE Hub, update its direction immediately
    if (this.state.connected) {
      for (const p of [1, 2]) {
        const m = this.state.motors[p];
        if (m.direction !== 'stop' && m.speed > 0) {
          this.ble.setMotor(m.direction, m.speed, p).catch(() => {});
        }
      }
    }
  }

  async stopMotor(targetPort = 'auto') {
    const ports =
      targetPort === 1 || targetPort === '1'
        ? [1]
        : targetPort === 2 || targetPort === '2'
          ? [2]
          : [1, 2];
    for (const p of ports) {
      this.state.motors[p] = { direction: 'stop', speed: 0 };
    }
    this.simulator.updateMotorHum?.('stop', 0);
    this._emitState();

    if (this.state.connected) {
      await this.ble.stopMotor(targetPort);
    }
  }

  async setManualPortType(port, deviceType) {
    if (port !== 1 && port !== 2) return;
    this.state.ports[port] = deviceType || null;
    this.state.portSources[port] = deviceType ? 'manual' : 'none';
    this._emitState();

    if (this.state.connected && typeof this.ble.setPortType === 'function') {
      await this.ble.setPortType(port, deviceType || null);
    }
  }

  async setLed(colorIndex) {
    const idx = clamp(Math.round(colorIndex), 0, 10);
    this.state.ledColor = idx;
    this._emitState();

    if (this.state.connected) {
      await this.ble.setLed(idx);
    }
  }

  /**
   * Always play musical notes on the controlling device's speaker (iPad/Android/PC)
   * AND buzz the BLE Smarthub piezo when connected.
   */
  async playTone(freqHz, durationMs = 350, label = null) {
    this.state.lastTone = { freqHz, durationMs, at: Date.now() };
    const displayLabel = label || `🎵 โน้ต ${Math.round(freqHz)} Hz`;
    this._flashActiveSoundLabel(displayLabel, durationMs);

    // Always play on controlling web device
    await this.simulator.playTone(freqHz, durationMs);

    // Also play on physical Smarthub when connected
    if (this.state.connected) {
      await this.ble.playTone(freqHz, durationMs);
    }
  }

  /**
   * Play a rich WeDo 2.0 functional sound effect (or custom recorded voice #0)
   * directly on the controlling device (and send a matching piezo tone to BLE Hub if connected).
   */
  async playSoundEffect(effectId) {
    const fx = getSoundEffectById(effectId);
    const duration =
      fx.id === 'custom' && this.simulator.sound?.customDurationMs
        ? this.simulator.sound.customDurationMs
        : fx.duration;

    this.state.lastEffect = { id: fx.id, duration, at: Date.now() };
    this._flashActiveSoundLabel(`${fx.icon} ${fx.label}`, duration);

    await this.simulator.playEffect(fx.id);

    if (this.state.connected) {
      await this.ble.playTone(fx.bleFreq, Math.min(duration, 450));
    }
    return duration;
  }

  async stopAll() {
    this.state.motors[1] = { direction: 'stop', speed: 0 };
    this.state.motors[2] = { direction: 'stop', speed: 0 };
    clearTimeout(this._soundLabelTimer);
    this.state.activeSoundLabel = null;
    this.simulator.stopTone();
    this._emitState();

    if (this.state.connected) {
      await this.ble.stopAll();
    }
  }

  // Interactive simulator controls
  setSimulatedDistance(val) {
    if (this.state.connected) return;
    this.state.distance = clamp(Math.round(val), 0, 10);
    this._emitState();
    this._emit('sensor', { kind: 'distance', value: this.state.distance });
  }

  setSimulatedTilt(direction) {
    if (this.state.connected) return;
    if (!TILT_STATES[direction]) return;
    this.state.tilt = direction;
    this._emitState();
    this._emit('sensor', { kind: 'tilt', value: this.state.tilt });
  }

  setSimulatedSoundLevel(val) {
    this.state.soundLevel = clamp(Math.round(val), 0, 10);
    this._emitState();
    this._emit('sensor', { kind: 'sound', value: this.state.soundLevel });
  }

  async startMicSensor() {
    if (this.state.micActive) return true;
    if (typeof this.simulator.startSoundMonitor !== 'function') {
      throw new Error('ไม่รองรับเซนเซอร์เสียง');
    }
    await this.simulator.startSoundMonitor((level) => {
      this.state.soundLevel = clamp(Math.round(level), 0, 10);
      this._emitState();
      this._emit('sensor', { kind: 'sound', value: this.state.soundLevel });
    });
    this.state.micActive = true;
    this._emitState();
    return true;
  }

  stopMicSensor() {
    this.simulator.stopSoundMonitor?.();
    if (this.state.micActive) {
      this.state.micActive = false;
      this.state.soundLevel = 0;
      this._emitState();
    }
  }

  pressSimulatedButton() {
    this.state.buttonPressed = true;
    this._emitState();
    this._emit('buttonPress', {});
    setTimeout(() => {
      this.state.buttonPressed = false;
      this._emitState();
    }, 220);
  }
}
