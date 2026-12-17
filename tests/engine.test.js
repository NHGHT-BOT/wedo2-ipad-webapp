import test from 'node:test';
import assert from 'node:assert/strict';
import { HubController } from '../js/simulator.js';
import { ProgramEngine } from '../js/engine.js';
import { STARTER_LESSONS } from '../js/lessons.js';

test('ProgramEngine executes motor_power, motor_cw, soundIndex, and motor_stop sequentially', async () => {
  const hub = new HubController();
  const visited = [];
  const engine = new ProgramEngine(hub, {
    stepDelayMs: 5,
    loopYieldMs: 5,
    onActiveBlock: (id) => {
      if (id) visited.push(id);
    },
  });

  await engine.run([
    { id: 'b0', type: 'motor_power', params: { power: 9 } },
    { id: 'b1', type: 'led', params: { color: 9 } },
    { id: 'b2', type: 'motor_cw', params: {} },
    { id: 'b3', type: 'sound', params: { soundIndex: 6, duration: 100 } }, // A4 = 440 Hz
    { id: 'b4', type: 'motor_stop', params: {} },
  ]);

  assert.deepEqual(visited, ['b0', 'b1', 'b2', 'b3', 'b4']);
  assert.equal(hub.getState().ledColor, 9);
  assert.equal(hub.getState().motors[1].direction, 'stop');
  assert.equal(hub.getState().lastTone.freqHz, 440);
  assert.equal(engine.isRunning(), false);
});

test('ProgramEngine executes motor_for for specified seconds then stops motor', async () => {
  const hub = new HubController();
  const engine = new ProgramEngine(hub, { stepDelayMs: 5, loopYieldMs: 5 });

  const runPromise = engine.run([
    { id: 'p1', type: 'motor_power', params: { power: 6 } },
    { id: 'f1', type: 'motor_for', params: { seconds: 0.08 } },
  ]);

  await new Promise((r) => setTimeout(r, 30));
  assert.equal(hub.getState().motors[1].direction, 'cw');
  assert.equal(hub.getState().motors[1].speed, 6);

  await runPromise;
  assert.equal(hub.getState().motors[1].direction, 'stop');
});

test('ProgramEngine executes finite repeat_start/repeat_end loop and fires onLoopIteration', async () => {
  const hub = new HubController();
  let ledCount = 0;
  const iterations = [];
  const origSetLed = hub.setLed.bind(hub);
  hub.setLed = async (c) => {
    ledCount++;
    return origSetLed(c);
  };

  const engine = new ProgramEngine(hub, {
    stepDelayMs: 5,
    loopYieldMs: 5,
    onLoopIteration: ({ startId, iteration }) => iterations.push({ startId, iteration }),
  });

  await engine.run([
    { id: 'r1', type: 'repeat_start', params: { times: 3 } },
    { id: 'l1', type: 'led', params: { color: 3 } },
    { id: 'r2', type: 'repeat_end', params: {} },
  ]);

  assert.equal(ledCount, 3);
  assert.deepEqual(iterations, [
    { startId: 'r1', iteration: 1 },
    { startId: 'r1', iteration: 2 },
    { startId: 'r1', iteration: 3 },
  ]);
});

test('ProgramEngine auto-closes unmatched repeat_start at end of block chain', async () => {
  const hub = new HubController();
  let ledCount = 0;
  const origSetLed = hub.setLed.bind(hub);
  hub.setLed = async (c) => {
    ledCount++;
    return origSetLed(c);
  };

  const engine = new ProgramEngine(hub, { stepDelayMs: 5, loopYieldMs: 5 });
  await engine.run([
    { id: 'r1', type: 'repeat_start', params: { times: 2 } },
    { id: 'l1', type: 'led', params: { color: 7 } },
  ]);

  assert.equal(ledCount, 2);
});

test('ProgramEngine forever loop emits incrementing iterations and stops cleanly on emergency stop', async () => {
  const hub = new HubController();
  const seenIterations = [];
  const engine = new ProgramEngine(hub, {
    stepDelayMs: 5,
    loopYieldMs: 10,
    onLoopIteration: ({ iteration }) => seenIterations.push(iteration),
  });

  const runPromise = engine.run([
    { id: 'r1', type: 'repeat_start', params: { times: 'forever' } },
    { id: 'm1', type: 'motor_cw', params: { speed: 9 } },
    { id: 'r2', type: 'repeat_end', params: {} },
  ]);

  await new Promise((r) => setTimeout(r, 150));
  assert.equal(engine.isRunning(), true);
  assert.equal(hub.getState().motors[1].direction, 'cw');
  assert.ok(seenIterations.length >= 2, `Expected >= 2 iterations, got ${seenIterations.length}`);

  await engine.stop();
  await runPromise;

  assert.equal(engine.isRunning(), false);
  assert.equal(hub.getState().motors[1].direction, 'stop');
});

test('ProgramEngine wait_distance supports threshold, closer, and any change modes', async () => {
  const hub = new HubController();
  hub.setSimulatedDistance(8);
  const engine = new ProgramEngine(hub, { stepDelayMs: 5, loopYieldMs: 5 });

  // closer mode
  const closerPromise = engine.run([
    { id: 'w1', type: 'wait_distance', params: { mode: 'closer' } },
    { id: 'l1', type: 'led', params: { color: 4 } },
  ]);

  await new Promise((r) => setTimeout(r, 35));
  hub.setSimulatedDistance(9); // moving further shouldn't unblock closer
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(hub.getState().ledColor, 6);

  hub.setSimulatedDistance(5); // closer than initial 8 -> unblocks!
  await closerPromise;
  assert.equal(hub.getState().ledColor, 4);

  // any change mode
  const anyPromise = engine.run([
    { id: 'w2', type: 'wait_distance', params: { mode: 'any' } },
    { id: 'l2', type: 'led', params: { color: 8 } },
  ]);
  await new Promise((r) => setTimeout(r, 30));
  hub.setSimulatedDistance(6);
  await anyPromise;
  assert.equal(hub.getState().ledColor, 8);
});

test('ProgramEngine wait_tilt supports shake mode from manual page 8', async () => {
  const hub = new HubController();
  hub.setSimulatedTilt('flat');
  const engine = new ProgramEngine(hub, { stepDelayMs: 5, loopYieldMs: 5 });

  const runPromise = engine.run([
    { id: 'w1', type: 'wait_tilt', params: { direction: 'shake' } },
    { id: 'l1', type: 'led', params: { color: 1 } },
  ]);

  await new Promise((r) => setTimeout(r, 35));
  assert.equal(hub.getState().ledColor, 6);

  hub.setSimulatedTilt('shake');
  await runPromise;
  assert.equal(hub.getState().ledColor, 1);
});

test('ProgramEngine wait_sound supports Sound Sensor Change and louder threshold modes', async () => {
  const hub = new HubController();
  hub.setSimulatedSoundLevel(2);
  const engine = new ProgramEngine(hub, { stepDelayMs: 5, loopYieldMs: 5 });

  // Sound Sensor Change mode (waits for sound level delta >= 2)
  const changePromise = engine.run([
    { id: 'ws1', type: 'wait_sound', params: { mode: 'change' } },
    { id: 'l1', type: 'led', params: { color: 5 } },
  ]);

  await new Promise((r) => setTimeout(r, 35));
  hub.setSimulatedSoundLevel(3); // delta = 1 should NOT trigger
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(hub.getState().ledColor, 6);

  hub.setSimulatedSoundLevel(5); // delta = 3 -> triggers!
  await changePromise;
  assert.equal(hub.getState().ledColor, 5);

  // Louder threshold mode
  hub.setSimulatedSoundLevel(2);
  const louderPromise = engine.run([
    { id: 'ws2', type: 'wait_sound', params: { mode: 'louder', threshold: 7 } },
    { id: 'l2', type: 'led', params: { color: 9 } },
  ]);

  await new Promise((r) => setTimeout(r, 35));
  hub.setSimulatedSoundLevel(6); // below threshold 7
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(hub.getState().ledColor, 5);

  hub.setSimulatedSoundLevel(7); // meets threshold -> triggers!
  await louderPromise;
  assert.equal(hub.getState().ledColor, 9);
});

test('ProgramEngine executes functional sound effect blocks on the controlling device', async () => {
  const hub = new HubController();
  const engine = new ProgramEngine(hub, { stepDelayMs: 5, loopYieldMs: 5 });

  await engine.run([
    { id: 'fx1', type: 'sound', params: { effect: 'victory' } },
  ]);

  assert.equal(hub.getState().lastEffect.id, 'victory');
  assert.equal(hub.simulator.lastEffect.id, 'victory');
});

test('ProgramEngine motor_power lookahead prevents backwards cw jerk before motor_ccw, while standalone motor_power still spins', async () => {
  const hub = new HubController();
  const motorCalls = [];
  const origSetMotor = hub.setMotor.bind(hub);
  hub.setMotor = async (dir, speed, port) => {
    motorCalls.push({ dir, speed });
    return origSetMotor(dir, speed, port);
  };

  const engine = new ProgramEngine(hub, { stepDelayMs: 5, loopYieldMs: 5 });

  // motor_power followed immediately by motor_ccw must NOT spin cw first
  await engine.run([
    { id: 'p1', type: 'motor_power', params: { power: 8 } },
    { id: 'd1', type: 'motor_ccw', params: {} },
    { id: 's1', type: 'motor_stop', params: {} },
  ]);
  assert.deepEqual(motorCalls, [{ dir: 'ccw', speed: 8 }]);

  // Standalone motor_power followed by wait_time (Manual Page 8 Example 1) still starts motor
  motorCalls.length = 0;
  await engine.run([
    { id: 'p2', type: 'motor_power', params: { power: 6 } },
    { id: 'w2', type: 'wait_time', params: { seconds: 0.05 } },
    { id: 's2', type: 'motor_stop', params: {} },
  ]);
  assert.deepEqual(motorCalls, [{ dir: 'cw', speed: 6 }]);
  assert.equal(hub.getState().motors[1].direction, 'stop');
});

test('STARTER_LESSONS includes 4 valid Thai manual-based lessons', () => {
  assert.equal(STARTER_LESSONS.length, 4);
  for (const lesson of STARTER_LESSONS) {
    assert.ok(lesson.id && lesson.title && lesson.description);
    assert.ok(Array.isArray(lesson.blocks) && lesson.blocks.length >= 6);
  }
});
