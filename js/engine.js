/**
 * Sequential Block Execution Engine for LEGO WeDo 2.0 Thai Block Coding.
 * Supports authentic WeDo 2.0 manual blocks: motor_cw, motor_ccw, motor_power, motor_for,
 * motor_stop, led, sound (by note or soundIndex 1..8), wait_time, wait_distance (threshold/closer/further/any),
 * wait_tilt (up/down/left/right/flat/shake), repeat_start / repeat_end (finite & forever loops) with iteration events.
 */
import { WEDO_NOTES, clamp, getNoteById } from './protocol.js';

export class ProgramEngine {
  constructor(
    hub,
    {
      onStateChange = () => {},
      onActiveBlock = () => {},
      onLoopIteration = () => {},
      onError = () => {},
      stepDelayMs = 180,
      loopYieldMs = 50,
    } = {}
  ) {
    this.hub = hub;
    this.onStateChange = onStateChange;
    this.onActiveBlock = onActiveBlock;
    this.onLoopIteration = onLoopIteration;
    this.onError = onError;
    this.stepDelayMs = stepDelayMs;
    this.loopYieldMs = loopYieldMs;

    this.running = false;
    this._runToken = 0;
    this._abortController = null;
  }

  isRunning() {
    return this.running;
  }

  /**
   * Build virtual jump map pairing each repeat_start with its matching repeat_end.
   * Unmatched repeat_start blocks automatically pair with a virtual end at blocks.length.
   */
  static compileLoops(blocks) {
    const startToEnd = new Map();
    const endToStart = new Map();
    const stack = [];

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.type === 'repeat_start') {
        stack.push(i);
      } else if (b.type === 'repeat_end' && stack.length > 0) {
        const startIdx = stack.pop();
        startToEnd.set(startIdx, i);
        endToStart.set(i, startIdx);
      }
    }

    const virtualEndStarts = [];
    while (stack.length > 0) {
      const startIdx = stack.pop();
      startToEnd.set(startIdx, blocks.length);
      virtualEndStarts.push(startIdx);
    }

    return { startToEnd, endToStart, virtualEndStarts };
  }

  async run(blocks) {
    if (this.running) {
      await this.stop();
    }

    const token = ++this._runToken;
    const ac = new AbortController();
    this._abortController = ac;
    this.running = true;
    this.onStateChange({ running: true });

    const program = Array.isArray(blocks)
      ? blocks.map((b) => ({ ...b, params: { ...(b.params || {}) } }))
      : [];
    const { endToStart, virtualEndStarts } = ProgramEngine.compileLoops(program);
    const loopCounters = new Map(); // startIdx -> remaining iterations (number | Infinity)
    const loopIterations = new Map(); // startIdx -> current iteration count (1, 2, 3...)
    const runtime = {
      currentPower: 8,
      lastDirection: 'cw',
    };

    try {
      let pc = 0;

      while (pc <= program.length) {
        if (this._isCancelled(token, ac.signal)) break;

        // Handle virtual auto-closed repeat_start blocks at end of chain
        if (pc === program.length) {
          let jumped = false;
          for (const startIdx of virtualEndStarts) {
            const remaining = loopCounters.get(startIdx);
            if (remaining && remaining > 1) {
              if (Number.isFinite(remaining)) {
                loopCounters.set(startIdx, remaining - 1);
              }
              const nextIter = (loopIterations.get(startIdx) || 1) + 1;
              loopIterations.set(startIdx, nextIter);
              this.onLoopIteration({
                startId: program[startIdx]?.id || null,
                endId: null,
                iteration: nextIter,
              });
              await this._sleep(this.loopYieldMs, ac.signal);
              pc = startIdx + 1;
              jumped = true;
              break;
            }
          }
          if (!jumped) break;
          continue;
        }

        const block = program[pc];
        if (!block || block.type === 'start') {
          pc++;
          continue;
        }

        if (block.type === 'repeat_start') {
          const rawTimes = block.params?.times;
          const total = rawTimes === 'forever' ? Infinity : Math.max(1, Number(rawTimes) || 2);
          loopCounters.set(pc, total);
          loopIterations.set(pc, 1);
          this.onLoopIteration({
            startId: block.id,
            endId: null,
            iteration: 1,
          });
          this.onActiveBlock(block.id);
          await this._sleep(Math.min(this.stepDelayMs, 90), ac.signal);
          pc++;
          continue;
        }

        if (block.type === 'repeat_end') {
          const startIdx = endToStart.get(pc);
          if (startIdx !== undefined && loopCounters.has(startIdx)) {
            const remaining = loopCounters.get(startIdx);
            if (remaining > 1) {
              if (Number.isFinite(remaining)) {
                loopCounters.set(startIdx, remaining - 1);
              }
              const nextIter = (loopIterations.get(startIdx) || 1) + 1;
              loopIterations.set(startIdx, nextIter);
              this.onActiveBlock(block.id);
              this.onLoopIteration({
                startId: program[startIdx]?.id || null,
                endId: block.id,
                iteration: nextIter,
              });
              await this._sleep(Math.max(this.loopYieldMs, 80), ac.signal);
              pc = startIdx + 1;
              continue;
            } else {
              loopCounters.delete(startIdx);
              loopIterations.delete(startIdx);
            }
          }
          pc++;
          continue;
        }

        this.onActiveBlock(block.id);
        const nextBlock = program[pc + 1] || null;
        await this._executeBlock(block, runtime, ac.signal, nextBlock);
        pc++;
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        this.onError(err);
      }
    } finally {
      if (this._runToken === token) {
        this.running = false;
        this._abortController = null;
        this.onActiveBlock(null);
        this.onStateChange({ running: false });
      }
    }
  }

  async stop() {
    this._runToken++;
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
    this.running = false;
    this.onActiveBlock(null);
    this.onStateChange({ running: false });
    await this.hub.stopAll();
  }

  _isCancelled(token, signal) {
    return this._runToken !== token || signal.aborted;
  }

  async _executeBlock(block, runtime, signal, nextBlock = null) {
    const p = block.params || {};
    switch (block.type) {
      case 'motor_power': {
        const power = clamp(Math.round(p.power ?? 8), 0, 10);
        runtime.currentPower = power;
        if (power === 0) {
          await this.hub.stopMotor(p.port || 'auto');
        } else {
          // Lookahead: if immediately followed by a direction/duration/stop block,
          // just store power so we never momentarily jerk the motor in the wrong direction!
          const nextType = nextBlock?.type;
          if (nextType === 'motor_cw') {
            runtime.lastDirection = 'cw';
          } else if (nextType === 'motor_ccw') {
            runtime.lastDirection = 'ccw';
          } else if (nextType !== 'motor_for' && nextType !== 'motor_stop') {
            await this.hub.setMotor(runtime.lastDirection, power, p.port || 'auto');
          }
        }
        await this._sleep(this.stepDelayMs, signal);
        break;
      }
      case 'motor_cw': {
        runtime.lastDirection = 'cw';
        const speed = p.speed != null ? clamp(Math.round(p.speed), 0, 10) : runtime.currentPower;
        if (speed <= 0) {
          await this.hub.stopMotor(p.port || 'auto');
        } else {
          await this.hub.setMotor('cw', speed, p.port || 'auto');
        }
        await this._sleep(this.stepDelayMs, signal);
        break;
      }
      case 'motor_ccw': {
        runtime.lastDirection = 'ccw';
        const speed = p.speed != null ? clamp(Math.round(p.speed), 0, 10) : runtime.currentPower;
        if (speed <= 0) {
          await this.hub.stopMotor(p.port || 'auto');
        } else {
          await this.hub.setMotor('ccw', speed, p.port || 'auto');
        }
        await this._sleep(this.stepDelayMs, signal);
        break;
      }
      case 'motor_for': {
        const dir = p.direction || runtime.lastDirection || 'cw';
        const speed = runtime.currentPower > 0 ? runtime.currentPower : 8;
        const ms = Math.max(50, Math.round((Number(p.seconds) || 1) * 1000));
        await this.hub.setMotor(dir, speed, p.port || 'auto');
        await this._sleep(ms, signal);
        await this.hub.stopMotor(p.port || 'auto');
        break;
      }
      case 'motor_stop':
        await this.hub.stopMotor(p.port || 'auto');
        await this._sleep(this.stepDelayMs, signal);
        break;
      case 'led':
        await this.hub.setLed(p.color ?? 6);
        await this._sleep(Math.max(this.stepDelayMs, 200), signal);
        break;
      case 'sound': {
        if (p.effect) {
          const fxDur = (await this.hub.playSoundEffect(p.effect)) || 450;
          await this._sleep(Math.max(120, fxDur), signal);
        } else {
          const note =
            p.soundIndex != null
              ? WEDO_NOTES[clamp(Math.round(p.soundIndex), 1, WEDO_NOTES.length) - 1]
              : getNoteById(p.note || 'C4');
          const duration = Math.max(100, Number(p.duration) || 350);
          await this.hub.playTone(note.freq, duration, `🎵 โน้ต ${note.label}`);
          await this._sleep(duration, signal);
        }
        break;
      }
      case 'wait_time': {
        const ms = Math.max(50, Math.round((Number(p.seconds) || 1) * 1000));
        await this._sleep(ms, signal);
        break;
      }
      case 'wait_distance': {
        const mode = p.mode || 'threshold';
        const initial = this.hub.getState().distance;
        if (mode === 'closer') {
          await this._waitForCondition(
            () => {
              const cur = this.hub.getState().distance;
              return initial > 0 ? cur < initial : cur <= 1;
            },
            signal
          );
        } else if (mode === 'further') {
          await this._waitForCondition(
            () => {
              const cur = this.hub.getState().distance;
              return initial < 10 ? cur > initial : cur >= 9;
            },
            signal
          );
        } else if (mode === 'any') {
          await this._waitForCondition(() => this.hub.getState().distance !== initial, signal);
        } else {
          const threshold = Number(p.maxDistance ?? 3);
          await this._waitForCondition(() => this.hub.getState().distance <= threshold, signal);
        }
        break;
      }
      case 'wait_tilt': {
        const target = p.direction || 'up';
        await this._waitForCondition(() => this.hub.getState().tilt === target, signal);
        break;
      }
      case 'wait_sound': {
        const mode = p.mode || 'change';
        let autoStartedMic = false;
        if (!this.hub.getState().micActive && typeof this.hub.startMicSensor === 'function') {
          try {
            await this.hub.startMicSensor();
            autoStartedMic = true;
          } catch {
            // Mic unavailable or denied — still works via Sound Sensor slider / setSimulatedSoundLevel
          }
        }
        try {
          if (mode === 'louder') {
            const threshold = clamp(Number(p.threshold ?? 5), 1, 10);
            await this._waitForCondition(() => (this.hub.getState().soundLevel ?? 0) >= threshold, signal);
          } else {
            const initial = this.hub.getState().soundLevel ?? 0;
            await this._waitForCondition(() => {
              const cur = this.hub.getState().soundLevel ?? 0;
              return Math.abs(cur - initial) >= 2;
            }, signal);
          }
        } finally {
          if (autoStartedMic && typeof this.hub.stopMicSensor === 'function') {
            this.hub.stopMicSensor();
          }
        }
        break;
      }
      default:
        await this._sleep(this.stepDelayMs, signal);
    }
  }

  _sleep(ms, signal) {
    if (signal.aborted) {
      return Promise.reject(createAbortError());
    }
    if (ms <= 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(createAbortError());
      };
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  _waitForCondition(predicate, signal) {
    if (signal.aborted) {
      return Promise.reject(createAbortError());
    }
    if (predicate()) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      let unsub = null;
      let poll = null;

      const cleanup = () => {
        if (unsub) {
          unsub();
          unsub = null;
        }
        if (poll) {
          clearInterval(poll);
          poll = null;
        }
        signal.removeEventListener('abort', onAbort);
      };

      const check = () => {
        if (signal.aborted) {
          cleanup();
          reject(createAbortError());
          return;
        }
        if (predicate()) {
          cleanup();
          resolve();
        }
      };

      const onAbort = () => {
        cleanup();
        reject(createAbortError());
      };

      signal.addEventListener('abort', onAbort, { once: true });
      if (typeof this.hub.on === 'function') {
        unsub = this.hub.on('state', check);
      }
      poll = setInterval(check, 50);
    });
  }
}

function createAbortError() {
  const err = new Error('Program stopped');
  err.name = 'AbortError';
  return err;
}
