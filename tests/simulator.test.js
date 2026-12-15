import test from 'node:test';
import assert from 'node:assert/strict';
import { HubController, WeDoSimulatorHub } from '../js/simulator.js';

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
