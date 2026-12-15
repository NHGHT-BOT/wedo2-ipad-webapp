/**
 * Web Bluetooth driver for LEGO Education WeDo 2.0 Smart Hub.
 * Compatible with iPad (Bluefy), Android (Chrome), and Desktop (Chrome/Edge).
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
  encodeMotorCommand,
  encodePiezoCommand,
  encodeTiltConfig,
} from './protocol.js';

export class WeDoBLEHub {
  constructor() {
    this.device = null;
    this.server = null;
    this.inputCmdChar = null;
    this.outputCmdChar = null;
    this.sensorValChar = null;
    this.attachedIoChar = null;
    this.buttonChar = null;
    this.batteryChar = null;

    this.queue = new WriteQueue(25);
    this.listeners = new Map();
    this.connected = false;
    this.hubName = 'WeDo 2.0 Hub';
    this.battery = null;
    this.ports = { 1: null, 2: null };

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

  async _writeChar(char, bytes) {
    if (!char || !this.connected) return;
    return this.queue.enqueue(async () => {
      if (!this.connected) return;
      if (typeof char.writeValue === 'function') {
        await char.writeValue(bytes);
      } else if (typeof char.writeValueWithResponse === 'function') {
        await char.writeValueWithResponse(bytes);
      } else if (typeof char.writeValueWithoutResponse === 'function') {
        await char.writeValueWithoutResponse(bytes);
      } else {
        throw new Error('Characteristic does not support writing');
      }
    });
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

    const hubService = await server.getPrimaryService(WEDO_HUB_SERVICE);
    const ioService = await server.getPrimaryService(WEDO_IO_SERVICE);

    this.inputCmdChar = await ioService.getCharacteristic(WEDO_INPUT_COMMAND_CHAR);
    this.outputCmdChar = await ioService.getCharacteristic(WEDO_OUTPUT_COMMAND_CHAR);
    this.sensorValChar = await ioService.getCharacteristic(WEDO_SENSOR_VALUE_CHAR);
    this.attachedIoChar = await hubService.getCharacteristic(WEDO_ATTACHED_IO_CHAR);
    this.buttonChar = await hubService.getCharacteristic(WEDO_BUTTON_CHAR);

    this.connected = true;

    // Optional: read Hub Name
    try {
      const nameChar = await hubService.getCharacteristic(WEDO_NAME_CHAR);
      const val = await nameChar.readValue();
      const decoded = new TextDecoder().decode(val).replace(/\0/g, '').trim();
      if (decoded) this.hubName = decoded;
    } catch {
      // Optional on some Bluefy versions
    }

    // Subscribe to notifications
    try {
      this.attachedIoChar.addEventListener('characteristicvaluechanged', this._onAttachedIO);
      await this.attachedIoChar.startNotifications();
    } catch (err) {
      console.warn('[WeDoBLEHub] Could not subscribe to Attached I/O:', err);
    }

    try {
      this.sensorValChar.addEventListener('characteristicvaluechanged', this._onSensorValue);
      await this.sensorValChar.startNotifications();
    } catch (err) {
      console.warn('[WeDoBLEHub] Could not subscribe to Sensor Values:', err);
    }

    try {
      this.buttonChar.addEventListener('characteristicvaluechanged', this._onButton);
      await this.buttonChar.startNotifications();
    } catch (err) {
      console.warn('[WeDoBLEHub] Could not subscribe to Button:', err);
    }

    // Optional: read Battery Level
    try {
      const batteryService = await server.getPrimaryService(BATTERY_SERVICE);
      this.batteryChar = await batteryService.getCharacteristic(BATTERY_LEVEL_CHAR);
      const battVal = await this.batteryChar.readValue();
      this.battery = battVal.getUint8(0);
      this.batteryChar.addEventListener('characteristicvaluechanged', this._onBattery);
      await this.batteryChar.startNotifications().catch(() => {});
    } catch {
      // Battery service may be hidden on Bluefy
    }

    // Configure LED index mode and light up green to confirm connection
    await this._writeChar(this.inputCmdChar, encodeLedModeConfig()).catch(() => {});
    await this.setLed(6).catch(() => {});

    this._emit('connected', {
      hubName: this.hubName,
      battery: this.battery,
      ports: { ...this.ports },
    });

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
    if (this.device) {
      this.device.removeEventListener('gattserverdisconnected', this._onDisconnected);
      this.device = null;
    }
    if (wasConnected) {
      this._emit('disconnected', {});
    }
  }

  _handleAttachedIO(event) {
    const info = decodeAttachedIO(event.target.value);
    if (info.port !== 1 && info.port !== 2) return;

    if (!info.attached) {
      this.ports[info.port] = null;
      this._emit('ports', { ...this.ports });
      return;
    }

    this.ports[info.port] = info.deviceType;
    this._emit('ports', { ...this.ports });

    // Automatically configure attached sensors into standard SI reporting mode
    if (info.deviceType === 'distance') {
      this._writeChar(this.inputCmdChar, encodeDistanceConfig(info.port)).catch(() => {});
    } else if (info.deviceType === 'tilt') {
      this._writeChar(this.inputCmdChar, encodeTiltConfig(info.port)).catch(() => {});
    }
  }

  _handleSensorValue(event) {
    const parsed = decodeSensorValue(event.target.value, this.ports);
    if (!parsed) return;
    if (parsed.kind === 'distance') {
      this._emit('distance', parsed.value);
    } else if (parsed.kind === 'tilt') {
      this._emit('tilt', parsed.value);
    }
  }

  _handleButton(event) {
    const dv = event.target.value;
    if (dv && dv.byteLength >= 1) {
      this._emit('button', dv.getUint8(0) === 1);
    }
  }

  _handleBattery(event) {
    const dv = event.target.value;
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

    // Fallback when Bluefy connects without sending initial Attached I/O packets:
    // avoid sending motor commands to a port known to hold a sensor.
    const safePorts = [1, 2].filter((p) => this.ports[p] !== 'distance' && this.ports[p] !== 'tilt');
    return safePorts.length > 0 ? safePorts : [1];
  }

  async setMotor(direction, speed, targetPort = 'auto') {
    if (!this.connected) return;
    const ports = this._resolveMotorPorts(targetPort);
    for (const port of ports) {
      await this._writeChar(this.outputCmdChar, encodeMotorCommand(port, direction, speed));
    }
  }

  async stopMotor(targetPort = 'auto') {
    return this.setMotor('stop', 0, targetPort);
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
    await this._writeChar(this.outputCmdChar, encodeMotorCommand(1, 'stop', 0)).catch(() => {});
    await this._writeChar(this.outputCmdChar, encodeMotorCommand(2, 'stop', 0)).catch(() => {});
    await this._writeChar(this.outputCmdChar, encodePiezoCommand(0, 0)).catch(() => {});
  }
}
