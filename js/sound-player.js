/**
 * Web Audio Sound Engine for the controlling device (iPad Bluefy, Android Chrome, Desktop).
 * Synthesizes WeDo 2.0 functional sound effects, warm musical notes, subtle motor hum,
 * UI action feedback clicks, and custom microphone voice recording (Manual Page 13 sound #0).
 * 100% DOM-guarded so Node unit tests run cleanly without browser audio APIs.
 */

export class DeviceSoundPlayer {
  constructor() {
    this.muted = false;
    this.sfxEnabled = true;
    this.motorSoundEnabled = true;

    this.audioCtx = null;
    this._unlockInstalled = false;
    this._activeNodes = new Set();

    // Continuous subtle motor hum nodes
    this._motorOsc = null;
    this._motorFilter = null;
    this._motorGain = null;

    // Custom recorded voice (Sound #0)
    this.customAudioBuffer = null;
    this.customAudioUrl = null;
    this.customDurationMs = 1000;
    this._activeHtmlAudio = null;
    this._recorder = null;
    this._recordStream = null;

    // Observable fields for unit tests & UI
    this.lastTone = null;
    this.lastEffect = null;
    this.lastUiAction = null;
  }

  /**
   * Unlock iOS WebKit / Bluefy & Android Chrome AudioContext on the very first touch/click
   * so delayed async block sounds (e.g. inside Loop Forever) play reliably.
   */
  installAudioUnlock() {
    if (this._unlockInstalled || typeof document === 'undefined') return;
    this._unlockInstalled = true;

    const unlock = () => {
      const ctx = this._ensureContext();
      if (!ctx) return;
      try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          ctx.resume().catch(() => {});
        }
        // Play a 1-frame silent buffer to unlock iOS WebKit audio channel
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // Ignore if browser blocks before gesture
      }
    };

    for (const evt of ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown']) {
      document.addEventListener(evt, unlock, { passive: true });
    }
  }

  _ensureContext() {
    if (typeof globalThis === 'undefined') return null;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.audioCtx) {
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === 'suspended' && typeof this.audioCtx.resume === 'function') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopAll();
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
  }

  setMotorSoundEnabled(enabled) {
    this.motorSoundEnabled = Boolean(enabled);
    if (!this.motorSoundEnabled) {
      this._stopMotorHum();
    }
  }

  hasRecording() {
    return Boolean(this.customAudioBuffer || this.customAudioUrl);
  }

  _trackNode(node) {
    this._activeNodes.add(node);
    const prevEnded = node.onended;
    node.onended = () => {
      this._activeNodes.delete(node);
      if (typeof prevEnded === 'function') prevEnded();
    };
  }

  stopTones() {
    for (const node of [...this._activeNodes]) {
      try {
        node.stop();
      } catch {
        // Already stopped
      }
      this._activeNodes.delete(node);
    }
    if (this._activeHtmlAudio) {
      try {
        this._activeHtmlAudio.pause();
        this._activeHtmlAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this._activeHtmlAudio = null;
    }
  }

  stopAll() {
    this.stopTones();
    this._stopMotorHum();
    if (this._recordTimer) {
      clearTimeout(this._recordTimer);
      this._recordTimer = null;
    }
    if (this._recorder && this._recorder.state === 'recording') {
      try {
        this._recorder.stop();
      } catch {
        // ignore
      }
    }
  }

  /**
   * Warm xylophone/marimba-like musical note played on the controlling device.
   */
  async playNote(freqHz, durationMs = 350) {
    this.lastTone = { freqHz, durationMs, at: Date.now() };
    if (this.muted || freqHz <= 0 || durationMs <= 0) return;

    const ctx = this._ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const dur = Math.max(0.08, durationMs / 1000);

      // Fundamental triangle oscillator
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freqHz, now);

      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.linearRampToValueAtTime(0.24, now + 0.015);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + dur + 0.02);
      this._trackNode(osc1);

      // Soft upper octave sine overtone for bright toy-xylophone sparkle
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freqHz * 2, now);

      gain2.gain.setValueAtTime(0.001, now);
      gain2.gain.linearRampToValueAtTime(0.07, now + 0.01);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.65);

      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now);
      osc2.stop(now + dur * 0.7);
      this._trackNode(osc2);
    } catch {
      // Ignore Web Audio errors in restricted contexts
    }
  }

  /**
   * Synthesize rich LEGO WeDo 2.0 functional sound effects on the controlling device.
   */
  async playEffect(effectId) {
    this.lastEffect = { id: effectId, at: Date.now() };
    if (this.muted) return;

    const ctx = this._ensureContext();
    if (!ctx) return;

    if (effectId === 'custom') {
      if (this.customAudioBuffer) {
        try {
          const src = ctx.createBufferSource();
          src.buffer = this.customAudioBuffer;
          src.connect(ctx.destination);
          src.start(ctx.currentTime);
          this._trackNode(src);
          return;
        } catch {
          // Fall through to HTML Audio or fallback effect
        }
      }
      if (this.customAudioUrl && typeof Audio !== 'undefined') {
        try {
          const audio = new Audio(this.customAudioUrl);
          this._activeHtmlAudio = audio;
          await audio.play();
          return;
        } catch {
          // Fallback to robot chime if audio playback fails
        }
      }
      effectId = 'robot';
    }

    const now = ctx.currentTime;
    try {
      switch (effectId) {
        case 'bell': {
          // Bright classroom chime (E5 -> C5)
          this._tone(ctx, 'sine', 659.25, now, 0.2, 0.22);
          this._tone(ctx, 'sine', 1318.5, now, 0.16, 0.07);
          this._tone(ctx, 'sine', 523.25, now + 0.18, 0.3, 0.22);
          this._tone(ctx, 'sine', 1046.5, now + 0.18, 0.24, 0.06);
          break;
        }
        case 'siren': {
          // Emergency siren sweep up & down
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1600, now);

          osc.frequency.setValueAtTime(580, now);
          osc.frequency.linearRampToValueAtTime(980, now + 0.32);
          osc.frequency.linearRampToValueAtTime(560, now + 0.66);

          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.14, now + 0.04);
          gain.gain.setValueAtTime(0.14, now + 0.58);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.7);
          this._trackNode(osc);
          break;
        }
        case 'robot': {
          // Playful R2-style rapid 4-step bleep arpeggio
          const freqs = [780, 1180, 620, 1340];
          freqs.forEach((f, idx) => {
            this._tone(ctx, 'square', f, now + idx * 0.1, 0.085, 0.11);
          });
          break;
        }
        case 'horn': {
          // Double car horn honk-honk
          for (const offset of [0, 0.24]) {
            this._tone(ctx, 'sawtooth', 349.23, now + offset, 0.17, 0.11);
            this._tone(ctx, 'sawtooth', 440.0, now + offset, 0.17, 0.09);
          }
          break;
        }
        case 'laser': {
          // Rocket / sci-fi downward frequency sweep
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(1350, now);
          osc.frequency.exponentialRampToValueAtTime(190, now + 0.38);

          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.42);
          this._trackNode(osc);
          break;
        }
        case 'victory': {
          // Cheerful fanfare C5 - E5 - G5 - C6
          const melody = [
            { f: 523.25, t: 0.0, d: 0.13 },
            { f: 659.25, t: 0.14, d: 0.13 },
            { f: 783.99, t: 0.28, d: 0.13 },
            { f: 1046.5, t: 0.42, d: 0.34 },
          ];
          for (const m of melody) {
            this._tone(ctx, 'triangle', m.f, now + m.t, m.d, 0.22);
          }
          break;
        }
        case 'warning': {
          // Crisp double obstacle alert beep
          this._tone(ctx, 'square', 880, now, 0.15, 0.12);
          this._tone(ctx, 'square', 880, now + 0.22, 0.22, 0.12);
          break;
        }
        case 'animal': {
          // Playful frog/bird chirp sweep
          for (const offset of [0, 0.22]) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(240, now + offset);
            osc.frequency.exponentialRampToValueAtTime(720, now + offset + 0.14);
            gain.gain.setValueAtTime(0.001, now + offset);
            gain.gain.linearRampToValueAtTime(0.22, now + offset + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + offset);
            osc.stop(now + offset + 0.2);
            this._trackNode(osc);
          }
          break;
        }
        default:
          await this.playNote(523.25, 350);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  _tone(ctx, type, freq, startTime, durationSec, peakGain = 0.16) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
    this._trackNode(osc);
  }

  /**
   * Subtle classroom-friendly functional audio cues for UI interactions (block snap, run, stop, connect).
   */
  playUiAction(kind) {
    this.lastUiAction = { kind, at: Date.now() };
    if (this.muted || !this.sfxEnabled) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    try {
      if (kind === 'snap') {
        // Short wooden LEGO brick snap click
        this._tone(ctx, 'triangle', 640, now, 0.035, 0.12);
        this._tone(ctx, 'sine', 960, now + 0.015, 0.025, 0.07);
      } else if (kind === 'start') {
        this._tone(ctx, 'triangle', 523.25, now, 0.09, 0.14);
        this._tone(ctx, 'triangle', 783.99, now + 0.08, 0.14, 0.14);
      } else if (kind === 'stop') {
        this._tone(ctx, 'triangle', 392.0, now, 0.09, 0.12);
        this._tone(ctx, 'triangle', 261.63, now + 0.07, 0.12, 0.12);
      } else if (kind === 'connect') {
        this._tone(ctx, 'sine', 523.25, now, 0.1, 0.15);
        this._tone(ctx, 'sine', 659.25, now + 0.09, 0.1, 0.15);
        this._tone(ctx, 'sine', 783.99, now + 0.18, 0.2, 0.16);
      }
    } catch {
      // Ignore audio errors
    }
  }

  /**
   * Gentle filtered electric motor hum that mirrors motor speed (1..10) on the controlling device.
   */
  updateMotorHum(direction, speed) {
    if (this.muted || !this.motorSoundEnabled || direction === 'stop' || Number(speed) <= 0) {
      this._stopMotorHum();
      return;
    }

    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clampedSpeed = Math.max(1, Math.min(10, Number(speed) || 5));
    const targetFreq = 62 + clampedSpeed * 13;

    try {
      if (!this._motorOsc) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(targetFreq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(240, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.032, now + 0.08);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);

        this._motorOsc = osc;
        this._motorFilter = filter;
        this._motorGain = gain;
      } else {
        this._motorOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
      }
    } catch {
      this._stopMotorHum();
    }
  }

  _stopMotorHum() {
    if (!this._motorOsc) return;
    const oscRef = this._motorOsc;
    const gainRef = this._motorGain;
    this._motorOsc = null;
    this._motorFilter = null;
    this._motorGain = null;
    try {
      const ctx = this.audioCtx;
      if (ctx && gainRef) {
        const now = ctx.currentTime;
        gainRef.gain.cancelScheduledValues(now);
        gainRef.gain.setValueAtTime(0.0001, now);
      }
      oscRef.stop();
      oscRef.disconnect();
    } catch {
      // already stopped
    }
  }

  /**
   * Record a short custom voice clip (up to 3 seconds) for Manual Page 13 Sound #0.
   * Decodes to Web Audio AudioBuffer when supported, with HTML5 Audio blob fallback.
   */
  async recordCustomVoice(maxDurationMs = 3000) {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      throw new Error('เบราว์เซอร์นี้ไม่รองรับการอัดเสียงผ่านไมโครโฟน');
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this._recordStream = stream;

    return new Promise((resolve, reject) => {
      const chunks = [];
      let recorder;
      try {
        recorder = new MediaRecorder(stream);
      } catch (err) {
        stream.getTracks().forEach((t) => t.stop());
        reject(err);
        return;
      }

      this._recorder = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onerror = (e) => {
        cleanupStream();
        reject(e.error || new Error('อัดเสียงไม่สำเร็จ'));
      };

      const cleanupStream = () => {
        stream.getTracks().forEach((t) => t.stop());
        this._recordStream = null;
        this._recorder = null;
      };

      recorder.onstop = async () => {
        cleanupStream();
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          if (this.customAudioUrl && typeof URL !== 'undefined') {
            URL.revokeObjectURL(this.customAudioUrl);
          }
          if (typeof URL !== 'undefined') {
            this.customAudioUrl = URL.createObjectURL(blob);
          }
          // Decode into AudioBuffer for reliable iOS WebKit playback
          const ctx = this._ensureContext();
          if (ctx && typeof blob.arrayBuffer === 'function') {
            try {
              const arrBuf = await blob.arrayBuffer();
              const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
              this.customAudioBuffer = decoded;
              this.customDurationMs = Math.max(400, Math.round(decoded.duration * 1000));
            } catch {
              this.customAudioBuffer = null;
              this.customDurationMs = maxDurationMs;
            }
          }
          resolve({ durationMs: this.customDurationMs });
        } catch (err) {
          reject(err);
        }
      };

      recorder.start();
      this._recordTimer = setTimeout(() => {
        this._recordTimer = null;
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, maxDurationMs);
    });
  }

  /**
   * Monitor live microphone sound level (0..10) for the WeDo 2.0 Sound Sensor Change block.
   */
  async startSoundMonitor(onLevel) {
    if (this._soundMonitorTimer) return true;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      throw new Error('เบราว์เซอร์นี้ไม่รองรับไมโครโฟน');
    }

    const ctx = this._ensureContext();
    if (!ctx) {
      throw new Error('เบราว์เซอร์นี้ไม่รองรับ Web Audio API');
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.4;
    source.connect(analyser);

    const data = new Uint8Array(analyser.fftSize);
    this._soundMonitorStream = stream;
    this._soundMonitorSource = source;
    this._soundMonitorAnalyser = analyser;

    let lastReported = -1;
    this._soundMonitorTimer = setInterval(() => {
      analyser.getByteTimeDomainData(data);
      let sumSq = 0;
      for (let i = 0; i < data.length; i++) {
        const norm = (data[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / data.length);
      // Scale RMS so quiet room ~0-1, speech ~3-6, clap/loud ~8-10
      const level = Math.min(10, Math.max(0, Math.round(rms * 35)));
      if (level !== lastReported) {
        lastReported = level;
        onLevel?.(level);
      }
    }, 60);

    return true;
  }

  stopSoundMonitor() {
    if (this._soundMonitorTimer) {
      clearInterval(this._soundMonitorTimer);
      this._soundMonitorTimer = null;
    }
    if (this._soundMonitorSource) {
      try {
        this._soundMonitorSource.disconnect();
      } catch {
        // ignore
      }
      this._soundMonitorSource = null;
    }
    this._soundMonitorAnalyser = null;
    if (this._soundMonitorStream) {
      this._soundMonitorStream.getTracks().forEach((t) => t.stop());
      this._soundMonitorStream = null;
    }
  }
}
