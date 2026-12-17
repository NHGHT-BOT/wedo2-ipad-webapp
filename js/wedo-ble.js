/**
 * Web Bluetooth driver for LEGO Education WeDo 2.0 Smart Hub.
 * Compatible with iPad (Bluefy), Android (Chrome), and Desktop (Chrome/Edge).
 * All GATT reads, notification subscriptions, and writes are strictly serialized through WriteQueue.
 */
import {
  BATTERY_LEVEL_CHAR,
  BATTERY_SERVICE,
  WEDO_ATTACHED_IO_CHAR,
  WEDO_BUTTON_CHAR,
  WEDO_HUB_SERVICE,
  WEDO_INPUT_COMMAND_CHAR,
  WEDO_IO_SERVICE,
  WEDO_NAME_CHAR,
  WEDO_OUTPUT_COMMAND_CHAR,
  WEDO_SENSOR_VALUE_CHAR,
  WriteQueue,
  decodeAttachedIO,
  decodeSensorValue,
  encodeDistanceConfig,
  encodeLedCommand,
  encodeLedModeConfig,
  encodeMotorBrakeCommand,
  encodeMotorCommand,
  encodePiezoCommand,
  encodeTiltConfig,
} from './protocol.js';

export class WeDoBLEHub {
  constructor({ queueDelayMs = 45, connectSettleMs = 80 } = {}) {
    this.device = null;
    this.server = null;
    this.inputCmdChar = null;
    this.outputCmdChar = null;
    this.sensorValChar = null;
    this.attachedIoChar = null;
    this.buttonChar = null;
    this.batteryChar = null;

    this.queue = new WriteQueue(queueDelayMs);
    this.connectSettleMs = connectSettleMs;
    this.listeners = new Map();
    this.connected = false;
    this.hubName = 'WeDo 2.0 Hub';
    this.battery = null;
    this.ports = { 1: null, 2: null };
    this.motorInverted = false;
    this._motorEpoch = 0;
    this._activeMotorPorts = new Set();

    this._onDisconnected = this._handleDisconnected.bind(this);
    this._onAttachedIO = this._handleAttachedIO.bind(this);
    this._onSensorValue = this._handleSensorValue.bind(this);
    this._onButton = this._handleButton.bind(this);
    this._onBattery = this._handleBattery.bind(this);
  }

  static isSupported() {
    return typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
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
      try {
        fn(payload);
      } catch (err) {
        console.error(`[WeDoBLEHub] Listener error (${event}):`, err);
      }
    }
  }

  async _enqueueGatt(fn) {
    return this.queue.enqueue(async () => {
      if (!this.connected) return null;
      return fn();
    });
  }

  async _readChar(char) {
    if (!char || !this.connected) return null;
    return this._enqueueGatt(() => char.readValue());
  }

  async _writeRaw(char, bytes) {
    if (typeof char.writeValueWithResponse === 'function' && (!char.properties || char.properties.write !== false)) {
      try {
        await char.writeValueWithResponse(bytes);
        return;
      } catch {
        // Fallback for wrappers (e.g. older Bluefy builds) that prefer writeValue
      }
    }
    if (typeof char.writeValue === 'function') {
      await char.writeValue(bytes);
    } else if (typeof char.writeValueWithoutResponse === 'function') {
      await char.writeValueWithoutResponse(bytes);
    } else {
      throw new Error('Characteristic does not support writing');
    }
  }

  async _writeChar(char, bytes) {
    if (!char || !this.connected) return;
    return this._enqueueGatt(() => this._writeRaw(char, bytes));
  }

  /**
   * Subscribe to a GATT notification characteristic safely for BOTH Chrome and Bluefy (iOS).
   * Attaches the listener before startNotifications() (for Chrome immediate bursts) AND
   * re-registers after startNotifications() resolves (required by Bluefy's WebBLE wrapper).
   */
  async _subscribeChar(char, handler, { readInitial = false } = {}) {
    if (!char || !this.connected) return;
    await this._enqueueGatt(async () => {
      char.addEventListener('characteristicvaluechanged', handler);
      await char.startNotifications();
      // Bluefy iOS quirk: re-bind listener AFTER startNotifications() resolves
      if (typeof char.removeEventListener === 'function') {
        char.removeEventListener('characteristicvaluechanged', handler);
      }
      char.addEventListener('characteristicvaluechanged', handler);
    });

    // Outside the queue task (no recursive queue deadlock!): check cached/initial value
    if (readInitial && this.connected) {
      if (char.value && char.value.byteLength >= 2) {
        handler({ target: char });
      } else if (char.properties?.read && typeof char.readValue === 'function') {
        try {
          const val = await this._readChar(char);
          if (val && val.byteLength >= 2) {
            handler({ target: { value: val } });
          }
        } catch {
          // Many hubs mark 0x1527 notify-only; ignore read errors
        }
      }
    }
  }

  async connect() {
    if (!WeDoBLEHub.isSupported()) {
      throw new Error('เบราว์เซอร์นี้ไม่รองรับ Web Bluetooth กรุณาเปิดผ่าน Bluefy (iPad) หรือ Chrome (Android)');
    }

    const device = await navigator.bluetooth.requestDevice({
      filters: [
        { services: [WEDO_HUB_SERVICE] },
        { namePrefix: 'LPF2' },
      ],
      optionalServices: [WEDO_HUB_SERVICE, WEDO_IO_SERVICE, BATTERY_SERVICE],
    });

    this.device = device;
    this.hubName = device.name || 'WeDo 2.0 Smart Hub';
    this.ports = { 1: null, 2: null };
    this.battery = null;

    device.addEventListener('gattserverdisconnected', this._onDisconnected);

    const server = await device.gatt.connect();
    this.server = server;

    if (this.connectSettleMs > 0) {
      await new Promise((r) => setTimeout(r, this.connectSettleMs));
    }

    const hubService = await server.getPrimaryService(WEDO_HUB_SERVICE);
    const ioService = await server.getPrimaryService(WEDO_IO_SERVICE);

    this.inputCmdChar = await ioService.getCharacteristic(WEDO_INPUT_COMMAND_CHAR);
    this.outputCmdChar = await ioService.getCharacteristic(WEDO_OUTPUT_COMMAND_CHAR);
    this.sensorValChar = await ioService.getCharacteristic(WEDO_SENSOR_VALUE_CHAR);
    this.attachedIoChar = await hubService.getCharacteristic(WEDO_ATTACHED_IO_CHAR);
    this.buttonChar = await hubService.getCharacteristic(WEDO_BUTTON_CHAR);

    this.connected = true;

    // 1. Optional Hub Name & Battery reads (strictly serialized via queue)
    try {
      const nameChar = await hubService.getCharacteristic(WEDO_NAME_CHAR);
      const val = await this._readChar(nameChar);
      if (val) {
        const decoded = new TextDecoder().decode(val).replace(/\0/g, '').trim();
        if (decoded) this.hubName = decoded;
      }
    } catch {
      // Optional on some Bluefy versions
    }

    try {
      const batteryService = await server.getPrimaryService(BATTERY_SERVICE);
      this.batteryChar = await batteryService.getCharacteristic(BATTERY_LEVEL_CHAR);
      const battVal = await this._readChar(this.batteryChar);
      if (battVal && battVal.byteLength >= 1) {
        this.battery = battVal.getUint8(0);
      }
      await this._subscribeChar(this.batteryChar, this._onBattery).catch(() => {});
    } catch {
      // Battery service may be hidden on Bluefy
    }

    // 2. Subscribe to Sensor Values (0x1560) and Button (0x1526) FIRST so 0x1560 is ready before sensor setup
    try {
      await this._subscribeChar(this.sensorValChar, this._onSensorValue);
    } catch (err) {
      console.warn('[WeDoBLEHub] Could not subscribe to Sensor Values:', err);
    }

    try {
      await this._subscribeChar(this.buttonChar, this._onButton);
    } catch (err) {
      console.warn('[WeDoBLEHub] Could not subscribe to Button:', err);
    }

    // 3. Configure LED color index mode and light up green to confirm connection
    await this._writeChar(this.inputCmdChar, encodeLedModeConfig()).catch(() => {});
    await this.setLed(6).catch(() => {});

    // 4. Emit 'connected' BEFORE subscribing to Attached I/O (matches node-poweredup order)
    //    so incoming 0x1527 port events update live connected state and never get overwritten!
    this._emit('connected', {
      hubName: this.hubName,
      battery: this.battery,
      ports: { ...this.ports },
    });

    // 5. Subscribe to Attached I/O (0x1527) LAST so initial port bursts trigger zero GATT collisions
    try {
      await this._subscribeChar(this.attachedIoChar, this._onAttachedIO, { readInitial: true });
    } catch (err) {
      console.warn('[WeDoBLEHub] Could not subscribe to Attached I/O:', err);
    }

    return { hubName: this.hubName, battery: this.battery };
  }

  async disconnect() {
    if (this.connected) {
      await this.stopAll().catch(() => {});
    }
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    } else {
      this._handleDisconnected();
    }
  }

  _handleDisconnected() {
    const wasConnected = this.connected;
    this.connected = false;
    this.server = null;
    this.inputCmdChar = null;
    this.outputCmdChar = null;
    this.sensorValChar = null;
    this.attachedIoChar = null;
    this.buttonChar = null;
    this.batteryChar = null;
    this.ports = { 1: null, 2: null };
    this._activeMotorPorts.clear();
    this._motorEpoch++;
    if (this.device) {
      this.device.removeEventListener('gattserverdisconnected', this._onDisconnected);
      this.device = null;
    }
    if (wasConnected) {
      this._emit('disconnected', {});
    }
  }

  _handleAttachedIO(event) {
    const val = event?.target?.value;
    if (!val) return;
    const info = decodeAttachedIO(val);
    if (info.port !== 1 && info.port !== 2) return;

    if (!info.attached) {
      this.ports[info.port] = null;
      this._emit('ports', { ...this.ports });
      return;
    }

    this.ports[info.port] = info.deviceType;
    this._emit('ports', { ...this.ports });

    // Automatically configure attached sensors into RAW reporting mode via queue
    if (info.deviceType === 'distance') {
      this._writeChar(this.inputCmdChar, encodeDistanceConfig(info.port)).catch(() => {});
    } else if (info.deviceType === 'tilt') {
      this._writeChar(this.inputCmdChar, encodeTiltConfig(info.port)).catch(() => {});
    }
  }

  /**
   * Manually assign or override a port's attached device type (helpful for 3rd-party/clone
   * hubs or iOS Bluefy sessions that don't replay initial 0x1527 events for pre-plugged wires).
   */
  async setPortType(port, deviceType) {
    if (port !== 1 && port !== 2) return;
    this.ports[port] = deviceType || null;
    this._emit('ports', { ...this.ports });

    if (!this.connected) return;
    if (deviceType === 'distance') {
      await this._writeChar(this.inputCmdChar, encodeDistanceConfig(port)).catch(() => {});
    } else if (deviceType === 'tilt') {
      await this._writeChar(this.inputCmdChar, encodeTiltConfig(port)).catch(() => {});
    }
  }

  _handleSensorValue(event) {
    const val = event?.target?.value;
    if (!val) return;
    const parsed = decodeSensorValue(val, this.ports);
    if (!parsed) return;
    if (parsed.kind === 'distance') {
      this._emit('distance', parsed.value);
    } else if (parsed.kind === 'tilt') {
      this._emit('tilt', parsed.value);
    }
  }

  _handleButton(event) {
    const dv = event?.target?.value;
    if (dv && dv.byteLength >= 1) {
      this._emit('button', dv.getUint8(0) === 1);
    }
  }

  _handleBattery(event) {
    const dv = event?.target?.value;
    if (dv && dv.byteLength >= 1) {
      this.battery = dv.getUint8(0);
      this._emit('battery', this.battery);
    }
  }

  isConnected() {
    return this.connected && Boolean(this.device?.gatt?.connected);
  }

  _resolveMotorPorts(targetPort = 'auto') {
    if (targetPort === 1 || targetPort === '1') return [1];
    if (targetPort === 2 || targetPort === '2') return [2];

    const detectedMotors = [1, 2].filter((p) => this.ports[p] === 'motor');
    if (detectedMotors.length > 0) return detectedMotors;

    const safePorts = [1, 2].filter((p) => this.ports[p] !== 'distance' && this.ports[p] !== 'tilt');
    return safePorts.length > 0 ? safePorts : [1];
  }

  setMotorInverted(inverted) {
    this.motorInverted = Boolean(inverted);
  }

  async setMotor(direction, speed, targetPort = 'auto') {
    if (!this.connected) return;
    if (direction === 'stop' || Number(speed) <= 0) {
      return this.stopMotor(targetPort);
    }
    const epoch = ++this._motorEpoch;
    const ports = this._resolveMotorPorts(targetPort);
    for (const port of ports) {
      this._activeMotorPorts.add(port);
      const packet = encodeMotorCommand(port, direction, speed, this.motorInverted);
      await this._enqueueGatt(async () => {
        if (epoch !== this._motorEpoch || !this.outputCmdChar) return;
        await this._writeRaw(this.outputCmdChar, packet);
      });
    }
  }

  _resolveStopPorts(targetPort = 'auto') {
    if (targetPort === 1 || targetPort === '1') {
      this._activeMotorPorts.delete(1);
      return [1];
    }
    if (targetPort === 2 || targetPort === '2') {
      this._activeMotorPorts.delete(2);
      return [2];
    }
    const set = new Set([...this._activeMotorPorts, ...this._resolveMotorPorts('auto')]);
    for (const p of [1, 2]) {
      if (this.ports[p] !== 'distance' && this.ports[p] !== 'tilt') {
        set.add(p);
      }
    }
    this._activeMotorPorts.clear();
    return [...set];
  }

  async stopMotor(targetPort = 'auto') {
    if (!this.connected) return;
    // Invalidate any queued motor start commands immediately
    ++this._motorEpoch;
    const ports = this._resolveStopPorts(targetPort);
    for (const port of ports) {
      await this._writeChar(this.outputCmdChar, encodeMotorBrakeCommand(port)).catch(() => {});
      await this._writeChar(this.outputCmdChar, encodeMotorCommand(port, 'stop', 0)).catch(() => {});
      await this._writeChar(this.outputCmdChar, encodeMotorCommand(port, 'stop', 0)).catch(() => {});
    }
  }

  async setLed(colorIndex) {
    if (!this.connected) return;
    await this._writeChar(this.outputCmdChar, encodeLedCommand(colorIndex));
  }

  async playTone(freqHz, durationMs = 400) {
    if (!this.connected) return;
    await this._writeChar(this.outputCmdChar, encodePiezoCommand(freqHz, durationMs));
  }

  async stopAll() {
    if (!this.connected) return;
    ++this._motorEpoch;
    this._activeMotorPorts.clear();
    for (const port of [1, 2]) {
      if (this.ports[port] === 'distance' || this.ports[port] === 'tilt') continue;
      await this._writeChar(this.outputCmdChar, encodeMotorBrakeCommand(port)).catch(() => {});
      await this._writeChar(this.outputCmdChar, encodeMotorCommand(port, 'stop', 0)).catch(() => {});
      await this._writeChar(this.outputCmdChar, encodeMotorCommand(port, 'stop', 0)).catch(() => {});
    }
    await this._writeChar(this.outputCmdChar, encodePiezoCommand(0, 0)).catch(() => {});
  }
}
