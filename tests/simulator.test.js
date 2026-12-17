import test from 'node:test';
import assert from 'node:assert/strict';
import { HubController, WeDoSimulatorHub } from '../js/simulator.js';
import { WeDoBLEHub } from '../js/wedo-ble.js';
import {
  DEVICE_DISTANCE,
  DEVICE_MOTOR,
  WEDO_ATTACHED_IO_CHAR,
  WEDO_BUTTON_CHAR,
  WEDO_HUB_SERVICE,
  WEDO_INPUT_COMMAND_CHAR,
  WEDO_IO_SERVICE,
  WEDO_OUTPUT_COMMAND_CHAR,
  WEDO_SENSOR_VALUE_CHAR,
} from '../js/protocol.js';

function createFakeBleHub() {
  const listeners = new Map();
  const calls = [];
  return {
    calls,
    on(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, new Set());
      listeners.get(evt).add(fn);
      return () => listeners.get(evt).delete(fn);
    },
    emit(evt, payload) {
      for (const fn of listeners.get(evt) || []) fn(payload);
    },
    async connect() {
      this.emit('connected', { hubName: 'LPF2 Test Hub', battery: 88, ports: { 1: 'motor', 2: 'distance' } });
    },
    async disconnect() {
      this.emit('disconnected', {});
    },
    async setMotor(dir, speed, port) {
      calls.push({ cmd: 'setMotor', dir, speed, port });
    },
    async setLed(color) {
      calls.push({ cmd: 'setLed', color });
    },
    async playTone(freq, dur) {
      calls.push({ cmd: 'playTone', freq, dur });
    },
    async stopAll() {
      calls.push({ cmd: 'stopAll' });
    },
  };
}

test('HubController defaults to simulator mode and updates motor, LED, tone, and sensors', async () => {
  const sim = new WeDoSimulatorHub();
  const ble = createFakeBleHub();
  const hub = new HubController({ bleHub: ble, simulator: sim });

  assert.equal(hub.getState().mode, 'simulator');
  assert.equal(hub.isConnected(), false);

  await hub.setMotor('cw', 7, 'auto');
  assert.deepEqual(hub.getState().motors[1], { direction: 'cw', speed: 7 });
  assert.equal(ble.calls.length, 0);

  await hub.setLed(9);
  assert.equal(hub.getState().ledColor, 9);

  await hub.playTone(440, 300);
  assert.equal(sim.lastTone.freqHz, 440);

  hub.setSimulatedDistance(2);
  assert.equal(hub.getState().distance, 2);

  hub.setSimulatedTilt('right');
  assert.equal(hub.getState().tilt, 'right');

  await hub.stopAll();
  assert.deepEqual(hub.getState().motors[1], { direction: 'stop', speed: 0 });
});

test('HubController delegates to BLE when connected and resets cleanly on disconnect', async () => {
  const ble = createFakeBleHub();
  const hub = new HubController({ bleHub: ble });

  await hub.connect();
  assert.equal(hub.isConnected(), true);
  assert.equal(hub.getState().mode, 'ble');
  assert.equal(hub.getState().hubName, 'LPF2 Test Hub');
  assert.equal(hub.getState().battery, 88);

  await hub.setMotor('ccw', 5, 1);
  await hub.setLed(3);
  await hub.playTone(523, 250);
  await hub.playSoundEffect('siren');
  await hub.stopAll();

  // Even while BLE connected, sound plays on the controlling device speaker too!
  assert.equal(hub.simulator.lastTone.freqHz, 523);
  assert.equal(hub.simulator.lastEffect.id, 'siren');

  assert.deepEqual(ble.calls, [
    { cmd: 'setMotor', dir: 'ccw', speed: 5, port: 1 },
    { cmd: 'setLed', color: 3 },
    { cmd: 'playTone', freq: 523, dur: 250 },
    { cmd: 'playTone', freq: 784, dur: 450 },
    { cmd: 'stopAll' },
  ]);

  // Sensor notifications from BLE update HubController state
  ble.emit('distance', 1);
  ble.emit('tilt', 'left');
  assert.equal(hub.getState().distance, 1);
  assert.equal(hub.getState().tilt, 'left');

  await hub.disconnect();
  assert.equal(hub.isConnected(), false);
  assert.equal(hub.getState().mode, 'simulator');
});

test('WeDoBLEHub serializes GATT setup, handles Bluefy post-startNotifications listeners, and supports manual port override', async () => {
  let inFlight = 0;
  let maxInFlight = 0;
  const writes = [];
  const subOrder = [];

  function makeMockChar(uuid, { bluefyDropPreListeners = false, onNotifyStart = null } = {}) {
    let listeners = [];
    return {
      uuid,
      value: null,
      properties: { notify: true, write: true, read: false },
      addEventListener(evt, fn) {
        if (evt === 'characteristicvaluechanged' && !listeners.includes(fn)) {
          listeners.push(fn);
        }
      },
      removeEventListener(evt, fn) {
        if (evt === 'characteristicvaluechanged') {
          listeners = listeners.filter((x) => x !== fn);
        }
      },
      emitValue(bytes) {
        this.value = new DataView(Uint8Array.from(bytes).buffer);
        for (const fn of [...listeners]) fn({ target: this });
      },
      async startNotifications() {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        subOrder.push(uuid);
        await new Promise((r) => setTimeout(r, 8));
        if (bluefyDropPreListeners) {
          // Simulate Bluefy iOS quirk where listeners added BEFORE startNotifications are wiped
          listeners = [];
        }
        inFlight--;
        if (onNotifyStart) onNotifyStart(this);
      },
      async writeValue(bytes) {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        writes.push({ uuid, bytes: [...bytes] });
        await new Promise((r) => setTimeout(r, 8));
        inFlight--;
      },
    };
  }

  const inputCmdChar = makeMockChar(WEDO_INPUT_COMMAND_CHAR);
  const outputCmdChar = makeMockChar(WEDO_OUTPUT_COMMAND_CHAR);
  const sensorValChar = makeMockChar(WEDO_SENSOR_VALUE_CHAR, { bluefyDropPreListeners: true });
  const buttonChar = makeMockChar(WEDO_BUTTON_CHAR, { bluefyDropPreListeners: true });
  const attachedIoChar = makeMockChar(WEDO_ATTACHED_IO_CHAR, {
    bluefyDropPreListeners: true,
    onNotifyStart: (ch) => {
      // Simulate Hub sending attached ports shortly after startNotifications resolves
      setTimeout(() => {
        ch.emitValue([1, 1, 0, DEVICE_MOTOR]);
        ch.emitValue([2, 1, 0, DEVICE_DISTANCE]);
      }, 10);
    },
  });

  const mockDevice = {
    name: 'LPF2 Mock Hub',
    addEventListener() {},
    removeEventListener() {},
    gatt: {
      connected: true,
      async connect() {
        return {
          async getPrimaryService(svc) {
            if (svc === WEDO_HUB_SERVICE) {
              return {
                async getCharacteristic(c) {
                  if (c === WEDO_ATTACHED_IO_CHAR) return attachedIoChar;
                  if (c === WEDO_BUTTON_CHAR) return buttonChar;
                  throw new Error('optional');
                },
              };
            }
            if (svc === WEDO_IO_SERVICE) {
              return {
                async getCharacteristic(c) {
                  if (c === WEDO_INPUT_COMMAND_CHAR) return inputCmdChar;
                  if (c === WEDO_OUTPUT_COMMAND_CHAR) return outputCmdChar;
                  if (c === WEDO_SENSOR_VALUE_CHAR) return sensorValChar;
                  throw new Error('missing');
                },
              };
            }
            throw new Error('optional battery');
          },
        };
      },
      disconnect() {
        this.connected = false;
      },
    },
  };

  const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { bluetooth: { requestDevice: async () => mockDevice } },
  });

  try {
    const ble = new WeDoBLEHub({ queueDelayMs: 5, connectSettleMs: 5 });
    const hub = new HubController({ bleHub: ble });

    await hub.connect();
    await new Promise((r) => setTimeout(r, 80));

    // Zero overlapping GATT operations!
    assert.equal(maxInFlight, 1);
    // 0x1560 subscribed BEFORE 0x1527
    assert.ok(subOrder.indexOf(WEDO_SENSOR_VALUE_CHAR) < subOrder.indexOf(WEDO_ATTACHED_IO_CHAR));
    // Ports properly detected despite Bluefy pre-listener wipe!
    assert.deepEqual(hub.getState().ports, { 1: 'motor', 2: 'distance' });
    // Distance sensor auto-configured on port 2
    assert.ok(
      writes.some(
        (w) =>
          w.uuid === WEDO_INPUT_COMMAND_CHAR &&
          w.bytes[2] === 2 &&
          w.bytes[3] === DEVICE_DISTANCE
      )
    );

    // Incoming RAW distance reading updates HubController state
    sensorValChar.emitValue([0x02, 0x02, 4, 0x00]);
    assert.equal(hub.getState().distance, 4);

    // Manual port override updates state and writes Tilt config to 0x1563
    await hub.setManualPortType(2, 'tilt');
    assert.equal(hub.getState().ports[2], 'tilt');
    assert.ok(
      writes.some(
        (w) =>
          w.uuid === WEDO_INPUT_COMMAND_CHAR &&
          w.bytes[2] === 2 &&
          w.bytes[3] === 0x22
      )
    );

    // Test stopMotor sends a single clean 0x00 stop packet (no 0x7f brake burst) and cancels stale queued motor starts
    writes.length = 0;
    const staleStart = hub.setMotor('cw', 10, 1);
    const stopPromise = hub.stopMotor('auto');
    await Promise.all([staleStart, stopPromise]);

    const outputWrites = writes.filter((w) => w.uuid === WEDO_OUTPUT_COMMAND_CHAR);
    const port1Writes = outputWrites.filter((w) => w.bytes[0] === 1);
    assert.equal(port1Writes.filter((w) => w.bytes[3] === 0x7f).length, 0, 'Should not send 0x7f brake burst');
    assert.ok(port1Writes.some((w) => w.bytes[3] === 0x00), 'Expected clean 0x00 stop packet on port 1');
    // Last packet for port 1 must be 0x00 (never restarted by staleStart)
    assert.equal(port1Writes.at(-1).bytes[3], 0x00);

    // Test stopAll stops BOTH ports unconditionally (even port 2 marked as tilt) and stops piezo
    writes.length = 0;
    await hub.stopAll();
    const stopAllWrites = writes.filter((w) => w.uuid === WEDO_OUTPUT_COMMAND_CHAR).map((w) => w.bytes);
    assert.deepEqual(stopAllWrites, [
      [1, 1, 1, 0],
      [2, 1, 1, 0],
      [5, 2, 4, 0, 0, 0, 0],
    ]);
  } finally {
    if (origNav) {
      Object.defineProperty(globalThis, 'navigator', origNav);
    } else {
      delete globalThis.navigator;
    }
  }
});

test('WeDoBLEHub defaults motor to port 1 when hub reports no ports, prefers write-without-response, and logs TX', async () => {
  const sent = [];
  const ble = new WeDoBLEHub({ queueDelayMs: 0, connectSettleMs: 0 });
  ble.connected = true;
  ble.outputCmdChar = {
    properties: { write: true, writeWithoutResponse: true },
    async writeValueWithoutResponse(b) { sent.push(['noresp', [...b]]); },
    async writeValueWithResponse(b) { sent.push(['resp', [...b]]); },
  };
  const logs = [];
  ble.on('log', (e) => logs.push(e));

  assert.deepEqual(ble._resolveMotorPorts('auto'), [1]);
  ble.ports = { 1: 'distance', 2: null };
  assert.deepEqual(ble._resolveMotorPorts('auto'), [2]);
  ble.ports = { 1: null, 2: null };

  await ble.setMotor('ccw', 10, 'auto');
  assert.deepEqual(sent, [['noresp', [1, 1, 1, 100]]]);
  assert.ok(logs.some((e) => e.kind === 'TX' && e.message.startsWith('01 01 01 64')));
});

test('WeDoBLEHub falls back to write-with-response and logs ERR when a write method fails', async () => {
  const ble = new WeDoBLEHub({ queueDelayMs: 0, connectSettleMs: 0 });
  ble.connected = true;
  const sent = [];
  ble.outputCmdChar = {
    properties: { write: true, writeWithoutResponse: true },
    async writeValueWithoutResponse() { throw new Error('boom'); },
    async writeValueWithResponse(b) { sent.push([...b]); },
  };
  const logs = [];
  ble.on('log', (e) => logs.push(e));
  await ble.setMotor('cw', 1, 1);
  assert.equal(sent.length, 1);
  assert.ok(logs.some((e) => e.kind === 'ERR' && e.message.includes('boom')));
});
