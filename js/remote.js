/**
 * Remote Control Mode UI controller for LEGO WeDo 2.0.
 * Touch-friendly motor controls, 10-color LED palette, 8-note xylophone, and emergency stop.
 */
import { WEDO_COLORS, WEDO_NOTES, WEDO_SOUND_EFFECTS, getColorByIndex } from './protocol.js';

export class RemoteController {
  constructor({ hub, onNotify = () => {}, onStopProgram = null, onEmergencyStop = null }) {
    this.hub = hub;
    this.onNotify = onNotify;
    this.onStopProgram = onStopProgram;
    this.onEmergencyStop = onEmergencyStop;

    this.selectedPort = 'auto';
    this.selectedSpeed = 7;
    this.holdMode = false; // false = tap-to-latch, true = hold-to-spin

    this.els = {
      portGroup: document.getElementById('remote-port-group'),
      holdToggle: document.getElementById('remote-hold-toggle'),
      btnCcw: document.getElementById('btn-motor-ccw'),
      btnStop: document.getElementById('btn-motor-stop'),
      btnCw: document.getElementById('btn-motor-cw'),
      speedVal: document.getElementById('remote-speed-val'),
      speedPills: document.getElementById('remote-speed-pills'),
      ledLabel: document.getElementById('remote-led-label'),
      ledGrid: document.getElementById('remote-led-grid'),
      fxGrid: document.getElementById('remote-fx-grid'),
      btnRecord: document.getElementById('btn-remote-record'),
      btnPlayVoice: document.getElementById('btn-remote-play-voice'),
      pianoGrid: document.getElementById('remote-piano-grid'),
      btnEmergency: document.getElementById('btn-emergency-stop'),
    };

    this._renderSpeedPills();
    this._renderLedGrid();
    this._renderFxGrid();
    this._renderPianoGrid();
    this._bindEvents();
    this.syncState(this.hub.getState());
  }

  _renderSpeedPills() {
    this.els.speedPills.innerHTML = '';
    for (let s = 1; s <= 10; s++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `speed-pill${s === this.selectedSpeed ? ' active' : ''}`;
      btn.dataset.speed = String(s);
      btn.textContent = String(s);
      btn.addEventListener('click', () => {
        this.selectedSpeed = s;
        this.els.speedVal.textContent = String(s);
        this.els.speedPills.querySelectorAll('.speed-pill').forEach((el) => {
          el.classList.toggle('active', Number(el.dataset.speed) === s);
        });
        // If motor is currently spinning in latch mode, update speed live!
        const st = this.hub.getState();
        const activeDir = this._getActiveMotorDirection(st);
        if (activeDir !== 'stop' && !this.holdMode) {
          this.hub.setMotor(activeDir, this.selectedSpeed, this.selectedPort);
        }
      });
      this.els.speedPills.appendChild(btn);
    }
  }

  _renderLedGrid() {
    this.els.ledGrid.innerHTML = '';
    for (const color of WEDO_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'led-swatch-btn';
      btn.dataset.color = String(color.index);
      btn.innerHTML = `
        <span class="led-circle" style="background:${color.hex}"></span>
        <span>${color.name}</span>
      `;
      btn.addEventListener('click', () => {
        this.hub.setLed(color.index);
      });
      this.els.ledGrid.appendChild(btn);
    }
  }

  _renderFxGrid() {
    if (!this.els.fxGrid) return;
    this.els.fxGrid.innerHTML = '';
    for (const fx of WEDO_SOUND_EFFECTS.filter((item) => item.id !== 'custom')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fx-btn';
      btn.dataset.effect = fx.id;
      btn.style.setProperty('--fx-color', fx.color);
      btn.innerHTML = `<span class="fx-icon">${fx.icon}</span><span>${fx.label}</span>`;
      btn.addEventListener('click', () => {
        this.hub.playSoundEffect(fx.id);
      });
      this.els.fxGrid.appendChild(btn);
    }
  }

  _renderPianoGrid() {
    this.els.pianoGrid.innerHTML = '';
    for (const note of WEDO_NOTES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'piano-key';
      btn.style.background = note.color;
      btn.dataset.note = note.id;
      btn.innerHTML = `<span>${note.label}</span><small>${note.id}</small>`;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.hub.playTone(note.freq, 350, `🎵 โน้ต ${note.label}`);
      });
      this.els.pianoGrid.appendChild(btn);
    }
  }

  _bindEvents() {
    // Port selector pills
    this.els.portGroup.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedPort = btn.dataset.port === 'auto' ? 'auto' : Number(btn.dataset.port);
        this.els.portGroup.querySelectorAll('.pill-btn').forEach((el) => {
          el.classList.toggle('active', el === btn);
        });
      });
    });

    // Hold vs Latch toggle
    this.els.holdToggle.addEventListener('click', () => {
      this.holdMode = !this.holdMode;
      this.els.holdToggle.setAttribute('aria-pressed', String(this.holdMode));
      this.els.holdToggle.textContent = this.holdMode ? '✋ กดค้างเพื่อหมุน' : '👆 แตะเพื่อหมุนค้าง';
      this.hub.stopMotor(this.selectedPort);
    });

    // Motor direction buttons (support both tap-to-latch and hold-to-spin)
    this._bindMotorDirButton(this.els.btnCcw, 'ccw');
    this._bindMotorDirButton(this.els.btnCw, 'cw');

    this.els.btnStop.addEventListener('click', async () => {
      if (this.onStopProgram) {
        await this.onStopProgram();
      }
      await this.hub.stopMotor(this.selectedPort);
    });

    this.els.btnRecord?.addEventListener('click', async () => {
      try {
        this.els.btnRecord.disabled = true;
        this.els.btnRecord.textContent = '🔴 กำลังอัด 3 วิ...';
        this.onNotify('🎤 กำลังอัดเสียงพูด 3 วินาที พูดได้เลยครับ!');
        await this.hub.recordCustomVoice(3000);
        this.onNotify('✅ อัดเสียงเสร็จแล้ว! แตะเล่นหรือใช้ในบล็อกเสียง #0 ได้เลย');
        await this.hub.playSoundEffect('custom');
      } catch (err) {
        this.onNotify(`⚠️ ${err?.message || 'ไม่สามารถเข้าถึงไมโครโฟนได้'}`);
      } finally {
        this.els.btnRecord.disabled = false;
        this.els.btnRecord.textContent = '🎤 อัดเสียง (3 วิ)';
      }
    });

    this.els.btnPlayVoice?.addEventListener('click', () => {
      this.hub.playSoundEffect('custom');
    });

    this.els.btnEmergency.addEventListener('click', async () => {
      if (this.onEmergencyStop) {
        await this.onEmergencyStop();
      } else {
        await this.hub.stopAll();
      }
      this.onNotify('🛑 หยุดมอเตอร์ โปรแกรม และเสียงทั้งหมดแล้ว');
    });
  }

  _bindMotorDirButton(btn, direction) {
    let activePointerId = null;

    btn.addEventListener('pointerdown', (e) => {
      if (!this.holdMode) return;
      e.preventDefault();
      activePointerId = e.pointerId;
      if (btn.setPointerCapture) {
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
      this.hub.setMotor(direction, this.selectedSpeed, this.selectedPort);
    });

    const releaseHold = (e) => {
      if (!this.holdMode) return;
      if (activePointerId === null || (e && e.pointerId !== undefined && e.pointerId !== activePointerId)) {
        return;
      }
      activePointerId = null;
      this.hub.stopMotor(this.selectedPort);
    };
    btn.addEventListener('pointerup', releaseHold);
    btn.addEventListener('pointercancel', releaseHold);

    btn.addEventListener('click', () => {
      if (this.holdMode) return;
      this.hub.setMotor(direction, this.selectedSpeed, this.selectedPort);
    });
  }

  _getActiveMotorDirection(state) {
    if (this.selectedPort === 1) return state.motors[1].direction;
    if (this.selectedPort === 2) return state.motors[2].direction;
    if (state.motors[1].direction !== 'stop') return state.motors[1].direction;
    if (state.motors[2].direction !== 'stop') return state.motors[2].direction;
    return 'stop';
  }

  syncState(state) {
    const dir = this._getActiveMotorDirection(state);
    this.els.btnCcw.classList.toggle('active', dir === 'ccw');
    this.els.btnCw.classList.toggle('active', dir === 'cw');
    this.els.btnStop.classList.toggle('active', dir === 'stop');

    const led = getColorByIndex(state.ledColor);
    this.els.ledLabel.textContent = led.index === 0 ? 'ปิดไฟ' : `สี${led.name}`;
    this.els.ledGrid.querySelectorAll('.led-swatch-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.color) === state.ledColor);
    });
    if (this.els.btnPlayVoice) {
      this.els.btnPlayVoice.classList.toggle('hidden', !state.hasCustomVoice);
    }
  }
}
