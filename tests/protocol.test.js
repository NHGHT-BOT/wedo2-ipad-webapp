import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_DISTANCE,
  DEVICE_MOTOR,
  DEVICE_TILT,
  WEDO_COLORS,
  WEDO_NOTES,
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
  speedToPowerByte,
} from '../js/protocol.js';

test('speedToPowerByte maps stop, brake, cw (physical negative), ccw (physical positive), and inverted accurately', () => {
  assert.equal(speedToPowerByte('stop', 5), 0x00);
  assert.equal(speedToPowerByte('brake', 5), 0x7f);
  assert.equal(speedToPowerByte('cw', 0), 0x00);
  // Default physical WeDo 2.0 axle polarity: cw = two's complement negative, ccw = positive
  assert.equal(speedToPowerByte('cw', 1), 256 - 30);
  assert.equal(speedToPowerByte('cw', 10), 256 - 100);
  assert.equal(speedToPowerByte('cw', 99), 256 - 100);
  assert.equal(speedToPowerByte('ccw', 1), 30);
  assert.equal(speedToPowerByte('ccw', 10), 100);
  // Inverted polarity swaps cw and ccw
  assert.equal(speedToPowerByte('cw', 10, true), 100);
  assert.equal(speedToPowerByte('ccw', 10, true), 256 - 100);
});

test('encodeMotorCommand and encodeMotorBrakeCommand build expected 4-byte WeDo 2.0 packets', () => {
  assert.deepEqual([...encodeMotorCommand(1, 'cw', 10)], [0x01, 0x01, 0x01, 156]);
  assert.deepEqual([...encodeMotorCommand(2, 'ccw', 10)], [0x02, 0x01, 0x01, 100]);
  assert.deepEqual([...encodeMotorCommand(1, 'cw', 10, true)], [0x01, 0x01, 0x01, 100]);
  assert.deepEqual([...encodeMotorCommand(1, 'stop', 5)], [0x01, 0x01, 0x01, 0x00]);
  assert.deepEqual([...encodeMotorBrakeCommand(2)], [0x02, 0x01, 0x01, 0x7f]);
});

test('encodeLedModeConfig and encodeLedCommand encode LED index packets', () => {
  assert.deepEqual(
    [...encodeLedModeConfig()],
    [0x01, 0x02, 0x06, 0x17, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]
  );
  assert.deepEqual([...encodeLedCommand(6)], [0x06, 0x04, 0x01, 6]);
  assert.deepEqual([...encodeLedCommand(99)], [0x06, 0x04, 0x01, 10]);
  assert.deepEqual([...encodeLedCommand(-2)], [0x06, 0x04, 0x01, 0]);
  assert.equal(WEDO_COLORS.length, 11);
});

test('encodePiezoCommand encodes frequency and duration as 16-bit little-endian', () => {
  // 440 Hz = 0x01B8, 500 ms = 0x01F4
  assert.deepEqual(
    [...encodePiezoCommand(440, 500)],
    [0x05, 0x02, 0x04, 0xb8, 0x01, 0xf4, 0x01]
  );
  assert.equal(WEDO_NOTES.length, 8);
});

test('encodeDistanceConfig and encodeTiltConfig encode 11-byte RAW sensor setup commands', () => {
  assert.deepEqual(
    [...encodeDistanceConfig(2)],
    [0x01, 0x02, 0x02, DEVICE_DISTANCE, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x01]
  );
  assert.deepEqual(
    [...encodeTiltConfig(1)],
    [0x01, 0x02, 0x01, DEVICE_TILT, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x01]
  );
});

test('decodeAttachedIO parses official 15-byte, clone LE, 3-byte, Powered Up, and detach events', () => {
  // Official WeDo 2.0 15-byte format: byte[2]=0x00, byte[3]=typeId
  assert.deepEqual(decodeAttachedIO(new Uint8Array([1, 1, 0, DEVICE_MOTOR, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])), {
    port: 1,
    attached: true,
    deviceType: 'motor',
    rawType: DEVICE_MOTOR,
  });
  assert.deepEqual(decodeAttachedIO(new Uint8Array([2, 1, 0, DEVICE_DISTANCE])), {
    port: 2,
    attached: true,
    deviceType: 'distance',
    rawType: DEVICE_DISTANCE,
  });
  // Clone / LPF2 LE-UInt16 format: byte[2]=typeId, byte[3]=0x00
  assert.deepEqual(decodeAttachedIO(new Uint8Array([2, 1, DEVICE_TILT, 0])), {
    port: 2,
    attached: true,
    deviceType: 'tilt',
    rawType: DEVICE_TILT,
  });
  // Short 3-byte format
  assert.deepEqual(decodeAttachedIO(new Uint8Array([1, 1, DEVICE_MOTOR])), {
    port: 1,
    attached: true,
    deviceType: 'motor',
    rawType: DEVICE_MOTOR,
  });
  // Powered Up Medium Linear Motor (0x26) + virtual attach event=2
  assert.deepEqual(decodeAttachedIO(new Uint8Array([1, 2, 0, 0x26])), {
    port: 1,
    attached: true,
    deviceType: 'motor',
    rawType: 0x26,
  });
  // Detach
  assert.deepEqual(decodeAttachedIO(new Uint8Array([1, 0])), {
    port: 1,
    attached: false,
    deviceType: null,
    rawType: null,
  });
});

test('decodeSensorValue parses 6-byte IEEE-754 float32 and 3-byte uint8 packets', () => {
  // 6-byte float32 distance = 4.2 on port 2
  const bufDist = new ArrayBuffer(6);
  const dvDist = new DataView(bufDist);
  dvDist.setUint8(0, 0x02);
  dvDist.setUint8(1, 0x02);
  dvDist.setFloat32(2, 4.2, true);
  assert.deepEqual(decodeSensorValue(dvDist, { 2: 'distance' }), {
    port: 2,
    kind: 'distance',
    value: 4,
  });

  // 6-byte float32 tilt = 7 ('left') on port 1
  const bufTilt = new ArrayBuffer(6);
  const dvTilt = new DataView(bufTilt);
  dvTilt.setUint8(0, 0x00);
  dvTilt.setUint8(1, 0x01);
  dvTilt.setFloat32(2, 7.0, true);
  assert.deepEqual(decodeSensorValue(dvTilt, { 1: 'tilt' }), {
    port: 1,
    kind: 'tilt',
    value: 'left',
    rawCode: 7,
  });

  // 3-byte uint8 fallback packet
  assert.deepEqual(decodeSensorValue(new Uint8Array([0x00, 0x02, 9]), { 2: 'tilt' }), {
    port: 2,
    kind: 'tilt',
    value: 'down',
    rawCode: 9,
  });
});

test('WriteQueue executes overlapping async tasks strictly sequentially', async () => {
  const queue = new WriteQueue(10);
  const order = [];
  let inFlight = 0;
  let maxInFlight = 0;

  const makeTask = (id, ms) => async () => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    order.push(`start-${id}`);
    await new Promise((r) => setTimeout(r, ms));
    order.push(`end-${id}`);
    inFlight--;
    return id;
  };

  const results = await Promise.all([
    queue.enqueue(makeTask(1, 15)),
    queue.enqueue(makeTask(2, 5)),
    queue.enqueue(makeTask(3, 5)),
  ]);

  assert.deepEqual(results, [1, 2, 3]);
  assert.equal(maxInFlight, 1);
  assert.deepEqual(order, ['start-1', 'end-1', 'start-2', 'end-2', 'start-3', 'end-3']);
});
