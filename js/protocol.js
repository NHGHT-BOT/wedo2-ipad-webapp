/**
 * LEGO Education WeDo 2.0 BLE GATT Protocol
 * Pure, DOM-free encoder/decoder utilities and sequential GATT write queue.
 */

export const WEDO_HUB_SERVICE = '00001523-1212-efde-1523-785feabcd123';
export const WEDO_NAME_CHAR = '00001524-1212-efde-1523-785feabcd123';
export const WEDO_BUTTON_CHAR = '00001526-1212-efde-1523-785feabcd123';
export const WEDO_ATTACHED_IO_CHAR = '00001527-1212-efde-1523-785feabcd123';

export const WEDO_IO_SERVICE = '00004f0e-1212-efde-1523-785feabcd123';
export const WEDO_SENSOR_VALUE_CHAR = '00001560-1212-efde-1523-785feabcd123';
export const WEDO_INPUT_COMMAND_CHAR = '00001563-1212-efde-1523-785feabcd123';
export const WEDO_OUTPUT_COMMAND_CHAR = '00001565-1212-efde-1523-785feabcd123';

export const BATTERY_SERVICE = '0000180f-0000-1000-8000-00805f9b34fb';
export const BATTERY_LEVEL_CHAR = '00002a19-0000-1000-8000-00805f9b34fb';

export const DEVICE_MOTOR = 0x01;
export const DEVICE_MOTOR_ALT = 0x02;
export const DEVICE_RGB_LED = 0x17;
export const DEVICE_TILT = 0x22;
export const DEVICE_DISTANCE = 0x23;

const MOTOR_TYPE_IDS = new Set([0x01, 0x02, 0x08, 0x26, 0x27]);
const TILT_TYPE_IDS = new Set([0x22, 0x28]);
const DISTANCE_TYPE_IDS = new Set([0x23, 0x25]);
const KNOWN_IO_TYPE_IDS = new Set([...MOTOR_TYPE_IDS, ...TILT_TYPE_IDS, ...DISTANCE_TYPE_IDS]);

export const WEDO_COLORS = [
  { index: 0, name: 'ปิดไฟ', hex: '#334155', textColor: '#ffffff' },
  { index: 1, name: 'ชมพู', hex: '#ec4899', textColor: '#ffffff' },
  { index: 2, name: 'ม่วง', hex: '#a855f7', textColor: '#ffffff' },
  { index: 3, name: 'น้ำเงิน', hex: '#2563eb', textColor: '#ffffff' },
  { index: 4, name: 'ฟ้า', hex: '#38bdf8', textColor: '#0f172a' },
  { index: 5, name: 'มิ้นต์', hex: '#2dd4bf', textColor: '#0f172a' },
  { index: 6, name: 'เขียว', hex: '#22c55e', textColor: '#ffffff' },
  { index: 7, name: 'เหลือง', hex: '#eab308', textColor: '#0f172a' },
  { index: 8, name: 'ส้ม', hex: '#f97316', textColor: '#ffffff' },
  { index: 9, name: 'แดง', hex: '#ef4444', textColor: '#ffffff' },
  { index: 10, name: 'ขาว', hex: '#f8fafc', textColor: '#0f172a' },
];

export const WEDO_NOTES = [
  { id: 'C4', label: 'โด', freq: 262, color: '#ef4444' },
  { id: 'D4', label: 'เร', freq: 294, color: '#f97316' },
  { id: 'E4', label: 'มี', freq: 330, color: '#eab308' },
  { id: 'F4', label: 'ฟา', freq: 349, color: '#22c55e' },
  { id: 'G4', label: 'ซอล', freq: 392, color: '#06b6d4' },
  { id: 'A4', label: 'ลา', freq: 440, color: '#3b82f6' },
  { id: 'B4', label: 'ที', freq: 494, color: '#8b5cf6' },
  { id: 'C5', label: 'โดสูง', freq: 523, color: '#ec4899' },
];

export const WEDO_SOUND_EFFECTS = [
  { id: 'custom', code: 0, label: 'เสียงอัดเอง', icon: '🎤', bleFreq: 523, duration: 1000, color: '#ec4899' },
  { id: 'bell', code: 'FX1', label: 'กระดิ่ง', icon: '🔔', bleFreq: 659, duration: 450, color: '#eab308' },
  { id: 'siren', code: 'FX2', label: 'ไซเรน', icon: '🚨', bleFreq: 784, duration: 700, color: '#ef4444' },
  { id: 'robot', code: 'FX3', label: 'หุ่นยนต์', icon: '🤖', bleFreq: 880, duration: 500, color: '#3b82f6' },
  { id: 'horn', code: 'FX4', label: 'แตรรถ', icon: '🚗', bleFreq: 349, duration: 500, color: '#f97316' },
  { id: 'laser', code: 'FX5', label: 'เลเซอร์', icon: '🚀', bleFreq: 988, duration: 420, color: '#8b5cf6' },
  { id: 'victory', code: 'FX6', label: 'ฉลองชัย', icon: '🎉', bleFreq: 523, duration: 760, color: '#22c55e' },
  { id: 'warning', code: 'FX7', label: 'เตือนภัย', icon: '⚠️', bleFreq: 880, duration: 520, color: '#f59e0b' },
  { id: 'animal', code: 'FX8', label: 'เสียงสัตว์', icon: '🐸', bleFreq: 440, duration: 480, color: '#14b8a6' },
];

export function getSoundEffectById(id) {
  return WEDO_SOUND_EFFECTS.find((fx) => fx.id === id) || WEDO_SOUND_EFFECTS[1];
}

export const TILT_STATES = {
  flat: { code: 0, id: 'flat', label: 'วางราบ', icon: '⏺' },
  up: { code: 3, id: 'up', label: 'เชิดขึ้น', icon: '⬆' },
  right: { code: 5, id: 'right', label: 'เอียงขวา', icon: '➡' },
  left: { code: 7, id: 'left', label: 'เอียงซ้าย', icon: '⬅' },
  down: { code: 9, id: 'down', label: 'ก้มลง', icon: '⬇' },
  shake: { code: 10, id: 'shake', label: 'เขย่า', icon: '〰' },
};

const TILT_CODE_MAP = {
  0: 'flat',
  3: 'up',
  5: 'right',
  7: 'left',
  9: 'down',
  10: 'shake',
};

export function clamp(val, min, max) {
  const num = Number(val);
  if (Number.isNaN(num)) return min;
  return Math.max(min, Math.min(max, num));
}

export function getColorByIndex(index) {
  const idx = clamp(Math.round(index), 0, WEDO_COLORS.length - 1);
  return WEDO_COLORS[idx];
}

export function getNoteById(noteId) {
  return WEDO_NOTES.find((n) => n.id === noteId) || WEDO_NOTES[0];
}

export function mapTiltCode(code) {
  const rounded = Math.round(Number(code));
  return TILT_CODE_MAP[rounded] || 'flat';
}

export const MOTOR_BRAKE_BYTE = 0x7f;

/**
 * Convert user-facing motor direction ('cw' | 'ccw' | 'stop' | 'brake') and speed (1..10)
 * into a WeDo 2.0 signed motor power byte.
 * On the physical LEGO WeDo 2.0 Medium Motor axle, positive (+30..+100) turns CCW
 * and two's-complement negative (256 - power) turns CW.
 */
export function speedToPowerByte(direction, speed, inverted = false, minPower = 30) {
  if (direction === 'brake') {
    return MOTOR_BRAKE_BYTE;
  }
  if (direction === 'stop' || Number(speed) <= 0) {
    return 0x00;
  }
  const clamped = clamp(Math.round(speed), 1, 10);
  const floor = clamp(Math.round(minPower), 1, 100);
  const power = Math.round(floor + ((clamped - 1) / 9) * (100 - floor));
  const effectiveDir = inverted ? (direction === 'cw' ? 'ccw' : 'cw') : direction;
  if (effectiveDir === 'cw') {
    return (256 - power) & 0xff;
  }
  return power & 0xff;
}

export function encodeMotorCommand(port, direction, speed, inverted = false, minPower = 30) {
  const p = clamp(Math.round(port), 1, 2);
  return new Uint8Array([p, 0x01, 0x01, speedToPowerByte(direction, speed, inverted, minPower)]);
}

export function encodeMotorBrakeCommand(port) {
  const p = clamp(Math.round(port), 1, 2);
  return new Uint8Array([p, 0x01, 0x01, MOTOR_BRAKE_BYTE]);
}

export function encodeLedModeConfig() {
  return new Uint8Array([0x01, 0x02, 0x06, DEVICE_RGB_LED, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
}

export function encodeLedCommand(colorIndex) {
  const idx = clamp(Math.round(colorIndex), 0, 10);
  return new Uint8Array([0x06, 0x04, 0x01, idx]);
}

export function encodePiezoCommand(freqHz, durationMs) {
  const freq = clamp(Math.round(freqHz), 0, 65535);
  const dur = clamp(Math.round(durationMs), 0, 65535);
  return new Uint8Array([
    0x05,
    0x02,
    0x04,
    freq & 0xff,
    (freq >> 8) & 0xff,
    dur & 0xff,
    (dur >> 8) & 0xff,
  ]);
}

export function encodeDistanceConfig(port) {
  const p = clamp(Math.round(port), 1, 2);
  return new Uint8Array([0x01, 0x02, p, DEVICE_DISTANCE, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x01]);
}

export function encodeTiltConfig(port) {
  const p = clamp(Math.round(port), 1, 2);
  return new Uint8Array([0x01, 0x02, p, DEVICE_TILT, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x01]);
}

function toDataView(data) {
  if (data instanceof DataView) return data;
  if (data instanceof Uint8Array) {
    return new DataView(data.buffer, data.byteOffset, data.byteLength);
  }
  if (data instanceof ArrayBuffer) {
    return new DataView(data);
  }
  const arr = Uint8Array.from(data || []);
  return new DataView(arr.buffer);
}

/**
 * Decode Attached I/O notification (0x1527).
 * Supports both official WeDo 2.0 format ([port, event, 0x00, typeId, ...])
 * and LPF2 little-endian / clone format ([port, event, typeId, 0x00, ...] or 3-byte [port, event, typeId]).
 */
export function decodeAttachedIO(data) {
  const dv = toDataView(data);
  if (dv.byteLength < 2) {
    return { port: null, attached: false, deviceType: null, rawType: null };
  }
  const port = dv.getUint8(0);
  const event = dv.getUint8(1);
  const attached = event !== 0;
  if (!attached) {
    return { port, attached: false, deviceType: null, rawType: null };
  }

  const b2 = dv.byteLength >= 3 ? dv.getUint8(2) : 0;
  const b3 = dv.byteLength >= 4 ? dv.getUint8(3) : 0;
  let rawType = null;
  if (KNOWN_IO_TYPE_IDS.has(b3)) {
    rawType = b3;
  } else if (KNOWN_IO_TYPE_IDS.has(b2)) {
    rawType = b2;
  } else if (b3 !== 0) {
    rawType = b3;
  } else if (b2 !== 0) {
    rawType = b2;
  }

  let deviceType = 'unknown';
  if (MOTOR_TYPE_IDS.has(rawType)) {
    deviceType = 'motor';
  } else if (DISTANCE_TYPE_IDS.has(rawType)) {
    deviceType = 'distance';
  } else if (TILT_TYPE_IDS.has(rawType)) {
    deviceType = 'tilt';
  }
  return { port, attached: true, deviceType, rawType };
}

/**
 * Decode Sensor Value notification (0x1560).
 * Handles both 6-byte SI float32 packets ([rev, port, f0, f1, f2, f3])
 * and shorter 3+ byte raw uint8 packets ([rev, port, val]).
 */
export function decodeSensorValue(data, portTypes = {}) {
  const dv = toDataView(data);
  if (dv.byteLength < 3) return null;

  const byte0 = dv.getUint8(0);
  const byte1 = dv.getUint8(1);
  const port = byte1 === 1 || byte1 === 2 ? byte1 : byte0 === 1 || byte0 === 2 ? byte0 : null;
  if (!port) return null;

  const kind = portTypes[port];
  if (!kind) return null;

  const rawValue = dv.byteLength >= 6 ? dv.getFloat32(2, true) : dv.getUint8(2);
  if (Number.isNaN(rawValue)) return null;

  if (kind === 'distance') {
    return {
      port,
      kind: 'distance',
      value: clamp(Math.round(rawValue), 0, 10),
    };
  }
  if (kind === 'tilt') {
    const rawCode = Math.round(rawValue);
    return {
      port,
      kind: 'tilt',
      value: mapTiltCode(rawCode),
      rawCode,
    };
  }
  return null;
}

/**
 * Sequential async queue to prevent overlapping Web Bluetooth GATT writes
 * ("GATT operation already in progress") on Bluefy (iOS) and Chrome (Android).
 */
export class WriteQueue {
  constructor(delayMs = 25) {
    this.delayMs = delayMs;
    this._tail = Promise.resolve();
  }

  enqueue(task) {
    const run = async () => {
      const result = await task();
      if (this.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, this.delayMs));
      }
      return result;
    };
    const next = this._tail.then(run, run);
    this._tail = next.catch(() => {});
    return next;
  }
}
