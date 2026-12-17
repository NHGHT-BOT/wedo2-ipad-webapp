/**
 * Authentic LEGO Education WeDo 2.0 Manual-Style Block Coding Workspace.
 * Renders snapped interlocking puzzle tiles, hanging Blue numeric / Orange sensor input plugs,
 * overarching Yellow Repeat / Loop Forever bridges with live loop-back animations,
 * step numbers, and a live Thai Pseudocode sequence strip.
 */
import {
  TILT_STATES,
  WEDO_COLORS,
  WEDO_NOTES,
  WEDO_SOUND_EFFECTS,
  getColorByIndex,
  getNoteById,
  getSoundEffectById,
} from './protocol.js';
import { STARTER_LESSONS, cloneLessonBlocks } from './lessons.js';
import { getBlockSvg, getSensorPlugSvg } from './block-icons.js';

const STORAGE_KEY = 'wedo2_saved_program_v3';

export const DISTANCE_MODES = [
  { id: 'threshold', label: 'เข้าใกล้ ≤ ระยะ', short: '≤' },
  { id: 'closer', label: 'วัตถุขยับเข้าใกล้', short: 'เข้าใกล้' },
  { id: 'further', label: 'วัตถุขยับถอยห่าง', short: 'ถอยห่าง' },
  { id: 'any', label: 'ระยะเปลี่ยนแปลง', short: 'เปลี่ยนระยะ' },
];

export const SOUND_SENSOR_MODES = [
  { id: 'change', label: 'เสียงเปลี่ยนแปลง (Sound Sensor Change)', short: 'เสียงเปลี่ยน' },
  { id: 'louder', label: 'เสียงดังเกินระดับที่กำหนด', short: 'ดัง ≥' },
];

export const BLOCK_DEFS = [
  // Flow (Yellow)
  {
    type: 'wait_time',
    category: 'flow',
    colorClass: 'wedo-yellow',
    title: 'รอเวลา',
    plugKind: 'number',
    defaultParams: { seconds: 1 },
    formatPlug: (p) => ({ text: `${p.seconds ?? 1} วิ` }),
    describeStep: (p) => `รอ ${p.seconds ?? 1} วินาที`,
  },
  {
    type: 'repeat_loop', // Palette entry that inserts a paired repeat_start + repeat_end arch
    category: 'flow',
    colorClass: 'wedo-yellow',
    title: 'วนซ้ำ (Loop)',
    paletteIcon: 'repeat_arch_palette',
    defaultParams: { times: 'forever' },
  },
  // Motor & Light Outputs (Green — Manual Pages 11-13)
  {
    type: 'motor_power',
    category: 'motor',
    colorClass: 'wedo-green',
    title: 'กำลังมอเตอร์',
    plugKind: 'number',
    defaultParams: { power: 8, port: 'auto' },
    formatPlug: (p) => ({ text: `${p.power ?? 8}` }),
    describeStep: (p) => `ตั้งกำลังมอเตอร์ระดับ ${p.power ?? 8}`,
  },
  {
    type: 'motor_cw',
    category: 'motor',
    colorClass: 'wedo-green',
    title: 'หมุนตามเข็ม',
    plugKind: null,
    defaultParams: { port: 'auto' },
    describeStep: () => 'หมุนมอเตอร์ตามเข็ม ↻',
  },
  {
    type: 'motor_ccw',
    category: 'motor',
    colorClass: 'wedo-green',
    title: 'หมุนทวนเข็ม',
    plugKind: null,
    defaultParams: { port: 'auto' },
    describeStep: () => 'หมุนมอเตอร์ทวนเข็ม ↺',
  },
  {
    type: 'motor_for',
    category: 'motor',
    colorClass: 'wedo-green',
    title: 'หมุนตามเวลา',
    plugKind: 'number',
    defaultParams: { seconds: 2, port: 'auto' },
    formatPlug: (p) => ({ text: `${p.seconds ?? 2} วิ` }),
    describeStep: (p) => `หมุนมอเตอร์นาน ${p.seconds ?? 2} วินาที`,
  },
  {
    type: 'motor_stop',
    category: 'motor',
    colorClass: 'wedo-green',
    title: 'หยุดมอเตอร์',
    plugKind: null,
    defaultParams: { port: 'auto' },
    describeStep: () => 'หยุดมอเตอร์',
  },
  {
    type: 'led',
    category: 'motor',
    colorClass: 'wedo-green',
    title: 'ไฟ Smarthub',
    plugKind: 'number',
    defaultParams: { color: 9 },
    formatPlug: (p) => {
      const c = getColorByIndex(p.color ?? 9);
      return { text: `${c.index}`, subLabel: c.name, dotColor: c.hex };
    },
    describeStep: (p) => {
      const c = getColorByIndex(p.color ?? 9);
      return c.index === 0 ? 'ปิดไฟ LED' : `เปิดไฟสี${c.name} (${c.index})`;
    },
  },
  // Sound Output (Red — Manual Page 13: Sound Effects, Custom Voice #0, or Notes 1..8)
  {
    type: 'sound',
    category: 'sound',
    colorClass: 'wedo-red',
    title: 'เล่นเสียง',
    plugKind: 'number',
    defaultParams: { effect: 'bell' },
    formatPlug: (p) => {
      if (p.effect) {
        const fx = getSoundEffectById(p.effect);
        return { text: `${fx.icon}`, subLabel: fx.label };
      }
      const idx = resolveSoundIndex(p);
      const note = WEDO_NOTES[idx - 1] || WEDO_NOTES[0];
      return { text: `${idx}`, subLabel: note.label };
    },
    describeStep: (p) => {
      if (p.effect) {
        const fx = getSoundEffectById(p.effect);
        return `เล่นเสียง ${fx.icon} ${fx.label}`;
      }
      const idx = resolveSoundIndex(p);
      const note = WEDO_NOTES[idx - 1] || WEDO_NOTES[0];
      return `เล่นเสียงโน้ต ${idx} (${note.label})`;
    },
  },
  // Wait For Sensors (Yellow Wait tile + Orange Sensor plug — Manual Pages 4, 7, 8, 17, 18)
  {
    type: 'wait_distance',
    category: 'sensor',
    colorClass: 'wedo-yellow',
    title: 'รอเซนเซอร์ระยะ',
    plugKind: 'sensor_distance',
    defaultParams: { mode: 'threshold', maxDistance: 3 },
    formatPlug: (p) => {
      const mode = p.mode || 'threshold';
      if (mode === 'closer') return { sensorKind: 'distance', mode, text: 'เข้าใกล้' };
      if (mode === 'further') return { sensorKind: 'distance', mode, text: 'ถอยห่าง' };
      if (mode === 'any') return { sensorKind: 'distance', mode, text: 'ระยะเปลี่ยน' };
      return { sensorKind: 'distance', mode: 'threshold', text: `≤ ${p.maxDistance ?? 3}` };
    },
    describeStep: (p) => {
      const mode = p.mode || 'threshold';
      if (mode === 'closer') return 'รอวัตถุขยับเข้าใกล้';
      if (mode === 'further') return 'รอวัตถุขยับถอยห่าง';
      if (mode === 'any') return 'รอระยะเปลี่ยนแปลง';
      return `รอพบวัตถุใกล้ (≤ ${p.maxDistance ?? 3})`;
    },
  },
  {
    type: 'wait_tilt',
    category: 'sensor',
    colorClass: 'wedo-yellow',
    title: 'รอเซนเซอร์เอียง',
    plugKind: 'sensor_tilt',
    defaultParams: { direction: 'shake' },
    formatPlug: (p) => {
      const dir = p.direction || 'shake';
      const st = TILT_STATES[dir] || TILT_STATES.shake;
      return { sensorKind: 'tilt', mode: dir, text: st.label };
    },
    describeStep: (p) => {
      const st = TILT_STATES[p.direction] || TILT_STATES.shake;
      return `รอเซนเซอร์เอียง (${st.label})`;
    },
  },
  {
    type: 'wait_sound',
    category: 'sensor',
    colorClass: 'wedo-yellow',
    title: 'รอเสียงเปลี่ยน',
    plugKind: 'sensor_sound',
    defaultParams: { mode: 'change', threshold: 5 },
    formatPlug: (p) => {
      const mode = p.mode || 'change';
      if (mode === 'louder') {
        return { sensorKind: 'sound', mode, text: `ดัง ≥ ${p.threshold ?? 5}` };
      }
      return { sensorKind: 'sound', mode: 'change', text: 'เสียงเปลี่ยน' };
    },
    describeStep: (p) => {
      const mode = p.mode || 'change';
      if (mode === 'louder') {
        return `รอเสียงดังเกินระดับ ${p.threshold ?? 5}`;
      }
      return 'รอเสียงเปลี่ยนแปลง (Sound Sensor Change)';
    },
  },
];

function resolveSoundIndex(params = {}) {
  if (params.soundIndex != null) {
    return Math.max(1, Math.min(WEDO_NOTES.length, Math.round(Number(params.soundIndex))));
  }
  if (params.note) {
    const found = WEDO_NOTES.findIndex((n) => n.id === params.note);
    if (found >= 0) return found + 1;
  }
  return 1;
}

const DEF_MAP = new Map(BLOCK_DEFS.map((d) => [d.type, d]));
const VALID_TYPES = new Set([...DEF_MAP.keys(), 'repeat_start', 'repeat_end']);

function makeId(prefix = 'blk') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export class BlockWorkspace {
  constructor({ engine, hub = null, onNotify = () => {}, openModal, closeModal }) {
    this.engine = engine;
    this.hub = hub || engine.hub;
    this.onNotify = onNotify;
    this.openModal = openModal;
    this.closeModal = closeModal;

    this.blocks = [];
    this.selectedId = null;
    this.insertBeforeId = null; // When pointing at a repeat_end ID, new palette blocks insert INSIDE that loop!
    this.activeRunningId = null;
    this.loopIterations = new Map(); // repeat_start ID -> iteration count while running
    this.activeCategory = 'all';
    this.draggedId = null;

    this.els = {
      btnRun: document.getElementById('btn-run-program'),
      btnStop: document.getElementById('btn-stop-program'),
      btnWrapForever: document.getElementById('btn-wrap-forever'),
      btnLessons: document.getElementById('btn-lessons'),
      btnClear: document.getElementById('btn-clear-blocks'),
      btnConfirmClear: document.getElementById('btn-confirm-clear'),
      blockCount: document.getElementById('block-count-badge'),
      canvasScroll: document.getElementById('block-canvas-scroll'),
      chain: document.getElementById('block-chain'),
      pseudocodeStrip: document.getElementById('pseudocode-strip'),
      actionBar: document.getElementById('block-action-bar'),
      selectedName: document.getElementById('selected-block-name'),
      btnMoveLeft: document.getElementById('btn-move-left'),
      btnMoveRight: document.getElementById('btn-move-right'),
      btnDuplicate: document.getElementById('btn-duplicate-block'),
      btnUnwrapLoop: document.getElementById('btn-unwrap-loop'),
      btnDelete: document.getElementById('btn-delete-block'),
      paletteCats: document.getElementById('palette-categories'),
      paletteTray: document.getElementById('palette-tray'),
      paramTitle: document.getElementById('param-modal-title'),
      paramBody: document.getElementById('param-modal-body'),
      lessonsBody: document.getElementById('lessons-modal-body'),
    };

    this._loadSavedOrDefault();
    this._renderPalette();
    this._renderLessonsModal();
    this._bindEvents();
    this.renderChain();
  }

  _loadSavedOrDefault() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.every((b) => b && VALID_TYPES.has(b.type))) {
          this.blocks = parsed;
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }
    // Default to Loop Forever siren lesson so students immediately see the iconic yellow Repeat arch!
    this.blocks = cloneLessonBlocks('siren-forever');
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.blocks));
    } catch {
      // Ignore storage errors
    }
  }

  _bindEvents() {
    this.els.btnRun.addEventListener('click', () => this.runProgram());
    this.els.btnStop.addEventListener('click', () => this.stopProgram());

    this.els.btnWrapForever?.addEventListener('click', () => this.wrapAllInLoopForever());

    this.els.btnLessons.addEventListener('click', () => {
      this.openModal('lessons-modal');
    });

    this.els.btnClear.addEventListener('click', () => {
      if (this.blocks.length === 0) return;
      this.openModal('confirm-modal');
    });

    this.els.btnConfirmClear.addEventListener('click', async () => {
      await this.stopProgram();
      this.blocks = [];
      this.selectedId = null;
      this.insertBeforeId = null;
      this._save();
      this.renderChain();
      this.closeModal('confirm-modal');
      this.onNotify('🗑 ล้างกระดานเรียบร้อยแล้ว');
    });

    this.els.btnMoveLeft.addEventListener('click', () => this._moveSelected(-1));
    this.els.btnMoveRight.addEventListener('click', () => this._moveSelected(1));
    this.els.btnDuplicate.addEventListener('click', () => this._duplicateSelected());
    this.els.btnUnwrapLoop?.addEventListener('click', () => this._unwrapSelectedLoop());
    this.els.btnDelete.addEventListener('click', () => this._deleteSelected());

    this.els.paletteCats.querySelectorAll('.cat-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCategory = btn.dataset.cat;
        this.els.paletteCats.querySelectorAll('.cat-pill').forEach((el) => {
          el.classList.toggle('active', el === btn);
        });
        this._renderPalette();
      });
    });

    // Tapping empty canvas resets selection & puts insertion cursor back at end of chain
    this.els.canvasScroll.addEventListener('click', (e) => {
      if (e.target === this.els.canvasScroll || e.target === this.els.chain) {
        this.selectedId = null;
        this.insertBeforeId = null;
        this.renderChain();
      }
    });
  }

  _renderPalette() {
    this.els.paletteTray.innerHTML = '';
    const items = BLOCK_DEFS.filter(
      (def) => this.activeCategory === 'all' || def.category === this.activeCategory
    );

    for (const def of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `palette-block-btn ${def.colorClass}`;
      btn.dataset.blockType = def.type;

      const svgMarkup = getBlockSvg(def.paletteIcon || def.type);
      let badgeHtml = '';
      if (def.plugKind === 'sensor_distance') {
        badgeHtml = `<span class="pal-mini-plug orange">ระยะ</span>`;
      } else if (def.plugKind === 'sensor_tilt') {
        badgeHtml = `<span class="pal-mini-plug orange">เอียง</span>`;
      } else if (def.plugKind === 'sensor_sound') {
        badgeHtml = `<span class="pal-mini-plug blue">เสียง</span>`;
      }

      btn.innerHTML = `
        <span class="pal-svg-wrap">${svgMarkup}${badgeHtml}</span>
        <span class="pal-label">${def.title}</span>
      `;
      btn.addEventListener('click', () => this.addBlock(def.type));
      this.els.paletteTray.appendChild(btn);
    }
  }

  _renderLessonsModal() {
    this.els.lessonsBody.innerHTML = '';
    for (const lesson of STARTER_LESSONS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'lesson-card';
      card.dataset.lessonId = lesson.id;
      card.innerHTML = `
        <div class="lesson-card-top">
          <span class="lesson-card-title">${lesson.icon} ${lesson.title}</span>
          <span class="lesson-level">${lesson.level}</span>
        </div>
        <p class="lesson-desc">${lesson.description}</p>
      `;
      card.addEventListener('click', async () => {
        await this.stopProgram();
        this.blocks = cloneLessonBlocks(lesson.id);
        this.selectedId = null;
        this.insertBeforeId = null;
        this._save();
        this.renderChain();
        this.closeModal('lessons-modal');
        this.onNotify(`📚 โหลดบทเรียน “${lesson.title}” แล้ว กด ▶ เล่นได้เลย!`);
      });
      this.els.lessonsBody.appendChild(card);
    }
  }

  /**
   * Wrap all top-level blocks into a single Yellow Loop Forever arch in 1 tap.
   */
  wrapAllInLoopForever() {
    if (this.blocks.length === 0) {
      this.addBlock('repeat_loop');
      return;
    }
    const alreadyWrapped =
      this.blocks[0]?.type === 'repeat_start' &&
      this.blocks[this.blocks.length - 1]?.type === 'repeat_end' &&
      this._findMatchingEnd(0) === this.blocks.length - 1;

    if (alreadyWrapped) {
      this.blocks[0].params = { times: 'forever' };
      this._save();
      this.renderChain();
      this.onNotify('🔄 ตั้งกรอบลูปนี้เป็น “วนซ้ำตลอดไป (Loop Forever)” แล้ว');
      return;
    }

    const startBlock = { id: makeId('loop'), type: 'repeat_start', params: { times: 'forever' } };
    const endBlock = { id: makeId('end'), type: 'repeat_end', params: {} };
    this.blocks = [startBlock, ...this.blocks, endBlock];
    this.selectedId = startBlock.id;
    this.insertBeforeId = endBlock.id;
    this._save();
    this.renderChain();
    this.onNotify('🔄 ครอบบล็อกทั้งหมดด้วยกรอบ Loop Forever แล้ว!');
  }

  addBlock(type) {
    if (type === 'repeat_loop') {
      const startBlock = { id: makeId('loop'), type: 'repeat_start', params: { times: 'forever' } };
      const endBlock = { id: makeId('end'), type: 'repeat_end', params: {} };

      const insertIdx = this._resolveInsertIndex();
      this.blocks.splice(insertIdx, 0, startBlock, endBlock);
      this.selectedId = startBlock.id;
      // Place insertion cursor right inside the new yellow arch so next palette taps go inside!
      this.insertBeforeId = endBlock.id;
      this._save();
      this.renderChain();
      this._scrollToBlock(startBlock.id);
      this.hub?.playUiAction?.('snap');
      this.onNotify('🔄 เพิ่มกรอบ Loop Forever แล้ว แตะบล็อกด้านล่างเพื่อใส่เข้าไปในลูปได้เลย!');
      return;
    }

    const def = DEF_MAP.get(type);
    if (!def) return;

    const newBlock = {
      id: makeId('blk'),
      type: def.type,
      params: { ...def.defaultParams },
    };

    const insertIdx = this._resolveInsertIndex();
    this.blocks.splice(insertIdx, 0, newBlock);
    this.selectedId = newBlock.id;
    // If inserting inside a loop, keep insertBeforeId pointing to that loop's repeat_end so kids can add several blocks in a row!
    this._save();
    this.renderChain();
    this._scrollToBlock(newBlock.id);
    this.hub?.playUiAction?.('snap');
  }

  _resolveInsertIndex() {
    if (this.insertBeforeId) {
      const beforeIdx = this.blocks.findIndex((b) => b.id === this.insertBeforeId);
      if (beforeIdx >= 0) return beforeIdx;
      this.insertBeforeId = null;
    }
    if (this.selectedId) {
      const selIdx = this.blocks.findIndex((b) => b.id === this.selectedId);
      if (selIdx >= 0) {
        const sel = this.blocks[selIdx];
        if (sel.type === 'repeat_start') {
          const endIdx = this._findMatchingEnd(selIdx);
          return endIdx >= 0 ? endIdx : selIdx + 1;
        }
        return selIdx + 1;
      }
    }
    return this.blocks.length;
  }

  _scrollToBlock(id) {
    requestAnimationFrame(() => {
      const el = this.els.chain.querySelector(`[data-block-id="${id}"]`);
      el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
  }

  _findMatchingEnd(startIdx) {
    let depth = 0;
    for (let i = startIdx; i < this.blocks.length; i++) {
      if (this.blocks[i].type === 'repeat_start') depth++;
      else if (this.blocks[i].type === 'repeat_end') {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  _moveSelected(delta) {
    const idx = this.blocks.findIndex((b) => b.id === this.selectedId);
    if (idx < 0) return;
    const item = this.blocks[idx];

    // If moving an entire loop group, move the whole [repeat_start ... repeat_end] slice as a unit
    if (item.type === 'repeat_start') {
      const endIdx = this._findMatchingEnd(idx);
      const sliceEnd = endIdx >= 0 ? endIdx : idx;
      const len = sliceEnd - idx + 1;
      if (delta < 0 && idx > 0) {
        const slice = this.blocks.splice(idx, len);
        this.blocks.splice(idx - 1, 0, ...slice);
      } else if (delta > 0 && sliceEnd < this.blocks.length - 1) {
        const slice = this.blocks.splice(idx, len);
        this.blocks.splice(idx + 1, 0, ...slice);
      }
      this._save();
      this.renderChain();
      return;
    }

    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= this.blocks.length) return;
    const [moved] = this.blocks.splice(idx, 1);
    this.blocks.splice(nextIdx, 0, moved);
    this._save();
    this.renderChain();
  }

  _duplicateSelected() {
    const idx = this.blocks.findIndex((b) => b.id === this.selectedId);
    if (idx < 0) return;
    const orig = this.blocks[idx];
    if (orig.type === 'repeat_start' || orig.type === 'repeat_end') return;
    const copy = {
      id: makeId('blk'),
      type: orig.type,
      params: { ...orig.params },
    };
    this.blocks.splice(idx + 1, 0, copy);
    this.selectedId = copy.id;
    this._save();
    this.renderChain();
  }

  _unwrapSelectedLoop() {
    const idx = this.blocks.findIndex((b) => b.id === this.selectedId);
    if (idx < 0 || this.blocks[idx].type !== 'repeat_start') return;
    const endIdx = this._findMatchingEnd(idx);
    if (endIdx >= 0) {
      this.blocks.splice(endIdx, 1);
    }
    this.blocks.splice(idx, 1);
    this.selectedId = null;
    this.insertBeforeId = null;
    this._save();
    this.renderChain();
    this.onNotify('แยกกรอบลูปออกแล้ว (บล็อกด้านในยังอยู่ครบ)');
  }

  _deleteSelected() {
    const idx = this.blocks.findIndex((b) => b.id === this.selectedId);
    if (idx < 0) return;
    const item = this.blocks[idx];

    if (item.type === 'repeat_start') {
      const endIdx = this._findMatchingEnd(idx);
      const count = endIdx >= 0 ? endIdx - idx + 1 : 1;
      this.blocks.splice(idx, count);
      this.selectedId = null;
      this.insertBeforeId = null;
    } else {
      this.blocks.splice(idx, 1);
      this.selectedId = null;
    }
    this._save();
    this.renderChain();
  }

  /**
   * Convert the flat block array into a nested render tree grouping matched repeat_start..repeat_end pairs.
   */
  _buildRenderNodes(start = 0, end = this.blocks.length) {
    const nodes = [];
    let i = start;
    while (i < end) {
      const blk = this.blocks[i];
      if (blk.type === 'repeat_start') {
        const matchEnd = this._findMatchingEnd(i);
        if (matchEnd >= 0 && matchEnd < end) {
          nodes.push({
            kind: 'loop',
            startBlock: blk,
            endBlock: this.blocks[matchEnd],
            children: this._buildRenderNodes(i + 1, matchEnd),
          });
          i = matchEnd + 1;
          continue;
        }
        // Unmatched repeat_start: wrap remainder visually so kids see it loops to the end
        nodes.push({
          kind: 'loop',
          startBlock: blk,
          endBlock: null,
          children: this._buildRenderNodes(i + 1, end),
        });
        break;
      } else if (blk.type === 'repeat_end') {
        i++;
        continue;
      } else {
        nodes.push({ kind: 'block', block: blk });
        i++;
      }
    }
    return nodes;
  }

  renderChain() {
    this.els.chain.innerHTML = '';
    const executableCount = this.blocks.filter((b) => b.type !== 'repeat_end').length;
    this.els.blockCount.textContent = `${executableCount} บล็อก`;

    // 1. Official Yellow Rounded-Left Start Block with Green Play Triangle
    const startWrap = document.createElement('div');
    startWrap.className = 'wedo-block-slot';

    const startTile = document.createElement('button');
    startTile.type = 'button';
    startTile.className = 'wedo-tile wedo-start';
    startTile.title = 'แตะเพื่อเริ่มโปรแกรม (Start Block)';
    startTile.innerHTML = `
      <span class="step-badge">▶</span>
      ${getBlockSvg('start')}
      <span class="tile-caption">เริ่มต้น</span>
    `;
    startTile.addEventListener('click', () => this.runProgram());
    startWrap.appendChild(startTile);
    this.els.chain.appendChild(startWrap);

    if (this.blocks.length === 0) {
      const hint = document.createElement('div');
      hint.className = 'empty-chain-hint';
      hint.textContent = '👈 แตะบล็อกคำสั่งด้านล่างเพื่อนำมาต่อตรงนี้ (หรือลองแตะ วนซ้ำ Loop Forever!)';
      this.els.chain.appendChild(hint);
      this._syncActionBar();
      this._renderPseudocode([]);
      return;
    }

    const tree = this._buildRenderNodes(0, this.blocks.length);
    const stepCounter = { n: 0 };
    const pseudoSteps = [];

    const renderNodesInto = (nodes, container, insideLoop = false) => {
      for (const node of nodes) {
        if (node.kind === 'loop') {
          const loopEl = this._createLoopGroupEl(node, stepCounter, pseudoSteps, renderNodesInto);
          container.appendChild(loopEl);
        } else {
          stepCounter.n++;
          const stepNum = stepCounter.n;
          const blockEl = this._createBlockSlotEl(node.block, stepNum);
          container.appendChild(blockEl);

          const def = DEF_MAP.get(node.block.type);
          pseudoSteps.push({
            id: node.block.id,
            stepNum,
            insideLoop,
            text: def?.describeStep ? def.describeStep(node.block.params) : def?.title || node.block.type,
          });
        }
      }
    };

    renderNodesInto(tree, this.els.chain, false);

    // Subtle "+" end-of-chain slot when insertion cursor is inside a loop so kids can easily switch back outside
    if (this.insertBeforeId) {
      const outBtn = document.createElement('button');
      outBtn.type = 'button';
      outBtn.className = 'loop-insert-btn outside';
      outBtn.title = 'แตะเพื่อเพิ่มบล็อกต่อนอกกรอบลูป';
      outBtn.innerHTML = `<span>+</span><small>ต่อนอกลูป</small>`;
      outBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.insertBeforeId = null;
        this.selectedId = null;
        this.renderChain();
        this.onNotify('ตำแหน่งเพิ่มบล็อกย้ายไปด้านนอกลูปแล้ว');
      });
      this.els.chain.appendChild(outBtn);
    }

    this._syncActionBar();
    this._renderPseudocode(pseudoSteps);
  }

  _createLoopGroupEl(node, stepCounter, pseudoSteps, renderNodesInto) {
    const { startBlock, endBlock, children } = node;
    const isForever = startBlock.params?.times === 'forever';
    const times = isForever ? 'forever' : Number(startBlock.params?.times) || 3;
    const isSelected = this.selectedId === startBlock.id;
    const isInsertTarget = Boolean(endBlock && this.insertBeforeId === endBlock.id);
    const iterCount = this.loopIterations.get(startBlock.id);

    const group = document.createElement('div');
    group.className = `wedo-loop-group${isSelected ? ' selected' : ''}${isForever ? ' is-forever' : ''}`;
    group.dataset.blockId = startBlock.id;
    if (endBlock) group.dataset.loopEndId = endBlock.id;

    // Top Continuous Yellow Arch Roof (shows Loop-Back direction clearly!)
    const arch = document.createElement('div');
    arch.className = 'wedo-loop-arch';
    const archLabel = isForever ? 'วนซ้ำตลอดไป (Loop Forever)' : `วนซ้ำ ${times} รอบ`;
    const iterBadgeText = iterCount ? `🔄 รอบที่ ${iterCount}` : isForever ? '∞ Forever' : `×${times}`;
    arch.innerHTML = `
      <span class="arch-flow-arrows">◂ ◂ ◂</span>
      <span class="arch-title">${archLabel}</span>
      <span class="arch-iter-badge" data-iter-badge="${startBlock.id}">${iterBadgeText}</span>
    `;
    arch.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedId = startBlock.id;
      this.renderChain();
      this._openParamPicker(startBlock);
    });
    group.appendChild(arch);

    // Body row: Left Yellow Pillar + Inner Snapped Blocks + "+" Slot + Right Yellow Loop Cap
    const body = document.createElement('div');
    body.className = 'wedo-loop-body';

    const leftPillar = document.createElement('div');
    leftPillar.className = 'wedo-loop-pillar';
    leftPillar.title = 'จุดเริ่มต้นกรอบวนซ้ำ';
    leftPillar.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedId = startBlock.id;
      this.renderChain();
    });
    body.appendChild(leftPillar);

    const innerTrack = document.createElement('div');
    innerTrack.className = 'wedo-loop-inner';

    const loopStartStep = stepCounter.n + 1;
    renderNodesInto(children, innerTrack, true);

    if (children.length === 0) {
      const emptyInner = document.createElement('div');
      emptyInner.className = 'loop-empty-placeholder';
      emptyInner.textContent = 'แตะบล็อกด้านล่างเพื่อใส่ในลูป';
      innerTrack.appendChild(emptyInner);
    }

    // Touch-friendly "+" button inside the loop so kids can add blocks directly into the arch
    if (endBlock) {
      const addInBtn = document.createElement('button');
      addInBtn.type = 'button';
      addInBtn.className = `loop-insert-btn${isInsertTarget ? ' active' : ''}`;
      addInBtn.title = 'แตะเพื่อเพิ่มบล็อกเข้าไปในลูปนี้';
      addInBtn.innerHTML = `<span>+</span><small>${isInsertTarget ? 'กำลังใส่ในลูป' : 'ใส่ในลูป'}</small>`;
      addInBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.insertBeforeId = this.insertBeforeId === endBlock.id ? null : endBlock.id;
        this.selectedId = null;
        this.renderChain();
      });
      innerTrack.appendChild(addInBtn);
    }

    body.appendChild(innerTrack);

    // Right Rounded Yellow Loop Cap with Chasing Arrows (Manual Page 4, 7, 8, 10)
    const capWrap = document.createElement('div');
    capWrap.className = 'wedo-loop-cap-wrap';

    const rightCap = document.createElement('button');
    rightCap.type = 'button';
    rightCap.className = 'wedo-loop-cap';
    if (this.activeRunningId === startBlock.id || (endBlock && this.activeRunningId === endBlock.id)) {
      rightCap.classList.add('running-active');
    }
    rightCap.title = 'แตะเพื่อตั้งค่าจำนวนรอบ หรือวนซ้ำตลอดไป (Loop Forever)';
    rightCap.innerHTML = `
      ${getBlockSvg('repeat_arrows')}
      <span class="cap-caption">${isForever ? 'ตลอดไป' : `${times} รอบ`}</span>
    `;
    rightCap.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedId = startBlock.id;
      this.renderChain();
      this._openParamPicker(startBlock);
    });
    capWrap.appendChild(rightCap);

    // Per the official manual: NO blue number box underneath when Loop Forever;
    // show Blue Numeric Input plug underneath ONLY for finite N repeats!
    if (!isForever) {
      const numPlug = document.createElement('button');
      numPlug.type = 'button';
      numPlug.className = 'wedo-plug wedo-plug-number';
      numPlug.textContent = String(times);
      numPlug.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectedId = startBlock.id;
        this.renderChain();
        this._openParamPicker(startBlock);
      });
      capWrap.appendChild(numPlug);
    }

    body.appendChild(capWrap);
    group.appendChild(body);

    // Record loop-back summary step for the Pseudocode strip
    pseudoSteps.push({
      id: endBlock?.id || startBlock.id,
      isLoopBack: true,
      text: isForever
        ? `↩ วนกลับไปขั้นที่ ${loopStartStep} ทำซ้ำตลอดไป (Loop Forever)`
        : `↩ วนกลับไปขั้นที่ ${loopStartStep} จนครบ ${times} รอบ`,
    });

    return group;
  }

  _createBlockSlotEl(block, stepNum) {
    const def = DEF_MAP.get(block.type);
    const slot = document.createElement('div');
    slot.className = 'wedo-block-slot';
    slot.dataset.blockId = block.id;

    const tile = document.createElement('div');
    tile.className = `wedo-tile ${def.colorClass}`;
    if (block.id === this.selectedId) tile.classList.add('selected');
    if (block.id === this.activeRunningId) tile.classList.add('running-active');
    tile.setAttribute('role', 'button');
    tile.setAttribute('tabindex', '0');
    tile.draggable = true;

    tile.innerHTML = `
      <span class="step-badge">${stepNum}</span>
      ${getBlockSvg(block.type)}
      <span class="tile-caption">${def.title}</span>
    `;

    tile.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedId = this.selectedId === block.id ? null : block.id;
      this.insertBeforeId = null;
      this.renderChain();
    });

    // Drag-and-drop reorder
    tile.addEventListener('dragstart', () => {
      this.draggedId = block.id;
      tile.classList.add('dragging');
    });
    tile.addEventListener('dragend', () => {
      this.draggedId = null;
      tile.classList.remove('dragging');
    });
    tile.addEventListener('dragover', (e) => e.preventDefault());
    tile.addEventListener('drop', (e) => {
      e.preventDefault();
      if (!this.draggedId || this.draggedId === block.id) return;
      const fromIdx = this.blocks.findIndex((b) => b.id === this.draggedId);
      const toIdx = this.blocks.findIndex((b) => b.id === block.id);
      if (fromIdx < 0 || toIdx < 0) return;
      const [moved] = this.blocks.splice(fromIdx, 1);
      this.blocks.splice(toIdx, 0, moved);
      this.selectedId = moved.id;
      this._save();
      this.renderChain();
    });

    slot.appendChild(tile);

    // Hanging Input Plug directly underneath the square block (Official Manual style!)
    if (def.plugKind && def.formatPlug) {
      const plugInfo = def.formatPlug(block.params);
      const plugBtn = document.createElement('button');
      plugBtn.type = 'button';

      if (def.plugKind === 'number') {
        plugBtn.className = 'wedo-plug wedo-plug-number';
        if (plugInfo.dotColor) {
          plugBtn.innerHTML = `<span class="plug-dot" style="background:${plugInfo.dotColor}"></span><span>${plugInfo.text}</span>`;
        } else if (plugInfo.subLabel) {
          plugBtn.innerHTML = `<span>${plugInfo.text}</span><small>${plugInfo.subLabel}</small>`;
        } else {
          plugBtn.textContent = plugInfo.text;
        }
      } else {
        // Orange LEGO Sensor Input plug (distance/tilt) or Sky-Blue Sound Sensor plug
        const isSoundPlug = def.plugKind === 'sensor_sound';
        plugBtn.className = `wedo-plug ${isSoundPlug ? 'wedo-plug-sound' : 'wedo-plug-sensor'}`;
        plugBtn.innerHTML = `
          ${getSensorPlugSvg(plugInfo.sensorKind, plugInfo.mode)}
          <span class="sensor-plug-label">${plugInfo.text}</span>
        `;
      }

      plugBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectedId = block.id;
        this.renderChain();
        this._openParamPicker(block);
      });

      slot.appendChild(plugBtn);
    }

    return slot;
  }

  _renderPseudocode(steps) {
    if (!this.els.pseudocodeStrip) return;
    if (steps.length === 0) {
      this.els.pseudocodeStrip.innerHTML = `<span class="pseudo-empty">📝 แถบลำดับการทำงานจะแสดงขั้นตอนภาษาไทยอัตโนมัติเมื่อคุณต่อบล็อกคำสั่ง</span>`;
      return;
    }

    const parts = [`<span class="pseudo-chip start">▶ เริ่มต้น</span>`];
    for (const s of steps) {
      const isActive = Boolean(this.activeRunningId && s.id === this.activeRunningId);
      if (s.isLoopBack) {
        parts.push(`<span class="pseudo-chip loop-back${isActive ? ' active' : ''}" data-pseudo-id="${s.id}">${s.text}</span>`);
      } else {
        const cls = `pseudo-chip${s.insideLoop ? ' in-loop' : ''}${isActive ? ' active' : ''}`;
        parts.push(`<span class="${cls}" data-pseudo-id="${s.id}"><strong>${s.stepNum}.</strong> ${s.text}</span>`);
      }
    }
    this.els.pseudocodeStrip.innerHTML = parts.join('<span class="pseudo-sep">➜</span>');
  }

  _syncActionBar() {
    const idx = this.blocks.findIndex((b) => b.id === this.selectedId);
    if (idx < 0) {
      this.els.actionBar.classList.add('hidden');
      return;
    }
    const block = this.blocks[idx];
    const isLoop = block.type === 'repeat_start';
    const def = DEF_MAP.get(block.type);

    this.els.selectedName.textContent = isLoop
      ? `เลือก: 🔄 กรอบวนซ้ำ (${block.params?.times === 'forever' ? 'ตลอดไป' : `${block.params?.times} รอบ`})`
      : `เลือก: ${def?.title || block.type}`;

    this.els.btnMoveLeft.disabled = idx === 0;
    const endIdx = isLoop ? this._findMatchingEnd(idx) : idx;
    this.els.btnMoveRight.disabled = (endIdx >= 0 ? endIdx : idx) >= this.blocks.length - 1;
    this.els.btnDuplicate.classList.toggle('hidden', isLoop);
    this.els.btnUnwrapLoop?.classList.toggle('hidden', !isLoop);
    this.els.actionBar.classList.remove('hidden');
  }

  _openParamPicker(block) {
    const isLoop = block.type === 'repeat_start';
    const def = DEF_MAP.get(block.type);
    this.els.paramTitle.textContent = isLoop
      ? '🔄 ตั้งค่ากรอบวนซ้ำ (Repeat Block)'
      : `ตั้งค่า: ${def?.title || block.type}`;
    this.els.paramBody.innerHTML = '';

    const updateAndClose = (patch) => {
      block.params = { ...block.params, ...patch };
      this._save();
      this.renderChain();
      this.closeModal('param-modal');
    };

    if (isLoop) {
      const title = document.createElement('p');
      title.className = 'picker-section-title';
      title.textContent = 'เลือกรูปแบบการวนซ้ำ (แบบคู่มือหน้า 10):';
      this.els.paramBody.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'picker-grid';
      const options = [
        { label: '∞ ตลอดไป (Forever)', value: 'forever' },
        { label: '2 รอบ', value: 2 },
        { label: '3 รอบ', value: 3 },
        { label: '4 รอบ', value: 4 },
        { label: '5 รอบ', value: 5 },
        { label: '10 รอบ', value: 10 },
      ];
      for (const o of options) {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = `picker-option${block.params.times === o.value ? ' active' : ''}`;
        opt.textContent = o.label;
        opt.addEventListener('click', () => updateAndClose({ times: o.value }));
        grid.appendChild(opt);
      }
      this.els.paramBody.appendChild(grid);
    } else if (block.type === 'motor_power') {
      const title = document.createElement('p');
      title.className = 'picker-section-title';
      title.textContent = 'เลือกระดับกำลังมอเตอร์ (0 หยุด – 10 เร็วสุด):';
      this.els.paramBody.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'picker-grid';
      for (let s = 1; s <= 10; s++) {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = `picker-option${(block.params.power ?? 8) === s ? ' active' : ''}`;
        opt.textContent = `ระดับ ${s}`;
        opt.addEventListener('click', () => updateAndClose({ power: s }));
        grid.appendChild(opt);
      }
      this.els.paramBody.appendChild(grid);
    } else if (block.type === 'motor_for' || block.type === 'wait_time') {
      const title = document.createElement('p');
      title.className = 'picker-section-title';
      title.textContent = block.type === 'motor_for' ? 'เลือกเวลาหมุนมอเตอร์ (วินาที):' : 'เลือกเวลารอ (วินาที):';
      this.els.paramBody.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'picker-grid';
      for (const sec of [0.5, 1, 2, 3, 5, 10]) {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = `picker-option${block.params.seconds === sec ? ' active' : ''}`;
        opt.textContent = `${sec} วินาที`;
        opt.addEventListener('click', () => updateAndClose({ seconds: sec }));
        grid.appendChild(opt);
      }
      this.els.paramBody.appendChild(grid);
    } else if (block.type === 'led') {
      const title = document.createElement('p');
      title.className = 'picker-section-title';
      title.textContent = 'เลือกหมายเลขสีไฟ LED บน Smarthub (0–10):';
      this.els.paramBody.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'picker-grid';
      for (const c of WEDO_COLORS) {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = `picker-option${block.params.color === c.index ? ' active' : ''}`;
        opt.innerHTML = `<span class="led-circle" style="background:${c.hex}"></span><span>${c.index}: ${c.name}</span>`;
        opt.addEventListener('click', () => updateAndClose({ color: c.index }));
        grid.appendChild(opt);
      }
      this.els.paramBody.appendChild(grid);
    } else if (block.type === 'sound') {
      // Section 1: Functional Sound Effects (played on iPad / Android / PC speaker)
      const tFx = document.createElement('p');
      tFx.className = 'picker-section-title';
      tFx.textContent = '🔊 เอฟเฟกต์เสียงตามฟังก์ชัน (ดังออกลำโพงเว็บ/แท็บเล็ต):';
      this.els.paramBody.appendChild(tFx);

      const fxGrid = document.createElement('div');
      fxGrid.className = 'picker-grid';
      for (const fx of WEDO_SOUND_EFFECTS.filter((item) => item.id !== 'custom')) {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = `picker-option${block.params.effect === fx.id ? ' active' : ''}`;
        opt.innerHTML = `<span style="font-size:1.3rem">${fx.icon}</span><span>${fx.label}</span>`;
        opt.addEventListener('click', () => {
          this.hub?.playSoundEffect?.(fx.id);
          updateAndClose({ effect: fx.id, soundIndex: undefined, note: undefined });
        });
        fxGrid.appendChild(opt);
      }
      this.els.paramBody.appendChild(fxGrid);

      // Section 2: Manual Page 13 Sound #0 — Record your own voice!
      const tRec = document.createElement('p');
      tRec.className = 'picker-section-title';
      tRec.textContent = '🎤 หมายเลข 0 — เสียงพูดที่อัดเอง (ตามคู่มือหน้า 13):';
      this.els.paramBody.appendChild(tRec);

      const recRow = document.createElement('div');
      recRow.className = 'picker-voice-row';

      const recBtn = document.createElement('button');
      recBtn.type = 'button';
      recBtn.className = 'voice-rec-btn';
      recBtn.textContent = '🎤 อัดเสียงใหม่ (3 วิ)';
      recBtn.addEventListener('click', async () => {
        try {
          recBtn.disabled = true;
          recBtn.textContent = '🔴 กำลังอัด 3 วิ...';
          await this.hub?.recordCustomVoice?.(3000);
          this.onNotify('✅ อัดเสียงเรียบร้อยแล้ว!');
          this.hub?.playSoundEffect?.('custom');
          updateAndClose({ effect: 'custom', soundIndex: undefined, note: undefined });
        } catch (err) {
          this.onNotify(`⚠️ ${err?.message || 'ไม่สามารถอัดเสียงได้'}`);
        } finally {
          recBtn.disabled = false;
          recBtn.textContent = '🎤 อัดเสียงใหม่ (3 วิ)';
        }
      });

      const useVoiceBtn = document.createElement('button');
      useVoiceBtn.type = 'button';
      useVoiceBtn.className = `picker-option${block.params.effect === 'custom' ? ' active' : ''}`;
      useVoiceBtn.textContent = '0: ใช้เสียงที่อัดเอง';
      useVoiceBtn.addEventListener('click', () => {
        this.hub?.playSoundEffect?.('custom');
        updateAndClose({ effect: 'custom', soundIndex: undefined, note: undefined });
      });

      recRow.appendChild(recBtn);
      recRow.appendChild(useVoiceBtn);
      this.els.paramBody.appendChild(recRow);

      // Section 3: Musical Notes 1..8
      const tNotes = document.createElement('p');
      tNotes.className = 'picker-section-title';
      tNotes.textContent = '🎹 หรือเลือกเสียงโน้ตดนตรี (1–8):';
      this.els.paramBody.appendChild(tNotes);

      const currentIdx = block.params.effect ? -1 : resolveSoundIndex(block.params);
      const grid = document.createElement('div');
      grid.className = 'picker-grid';
      WEDO_NOTES.forEach((n, i) => {
        const num = i + 1;
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = `picker-option${currentIdx === num ? ' active' : ''}`;
        opt.innerHTML = `<span>${num}: ${n.label}</span><small>${n.id}</small>`;
        opt.addEventListener('click', () => {
          this.hub?.playTone?.(n.freq, 300, `🎵 โน้ต ${n.label}`);
          updateAndClose({ effect: undefined, soundIndex: num, note: n.id, duration: 350 });
        });
        grid.appendChild(opt);
      });
      this.els.paramBody.appendChild(grid);
    } else if (block.type === 'wait_distance') {
      const t1 = document.createElement('p');
      t1.className = 'picker-section-title';
      t1.textContent = 'โหมดตรวจจับการเคลื่อนไหว (คู่มือหน้า 17):';
      this.els.paramBody.appendChild(t1);

      const modeGrid = document.createElement('div');
      modeGrid.className = 'picker-grid';
      for (const m of DISTANCE_MODES.filter((x) => x.id !== 'threshold')) {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = `picker-option${block.params.mode === m.id ? ' active' : ''}`;
        opt.textContent = m.label;
        opt.addEventListener('click', () => updateAndClose({ mode: m.id }));
        modeGrid.appendChild(opt);
      }
      this.els.paramBody.appendChild(modeGrid);

      const t2 = document.createElement('p');
      t2.className = 'picker-section-title';
      t2.textContent = 'หรือรอจนกว่าวัตถุเข้ามาใกล้กว่าหรือเท่ากับระยะ:';
      this.els.paramBody.appendChild(t2);

      const distGrid = document.createElement('div');
      distGrid.className = 'picker-grid';
      for (let d = 1; d <= 8; d++) {
        const isActive = (block.params.mode || 'threshold') === 'threshold' && block.params.maxDistance === d;
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = `picker-option${isActive ? ' active' : ''}`;
        opt.textContent = `ระยะ ≤ ${d}`;
        opt.addEventListener('click', () => updateAndClose({ mode: 'threshold', maxDistance: d }));
        distGrid.appendChild(opt);
      }
      this.els.paramBody.appendChild(distGrid);
    } else if (block.type === 'wait_tilt') {
      const title = document.createElement('p');
      title.className = 'picker-section-title';
      title.textContent = 'เลือกทิศทางเซนเซอร์เอียงทั้ง 6 แบบ (คู่มือหน้า 17–18):';
      this.els.paramBody.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'picker-grid';
      for (const dir of ['shake', 'up', 'down', 'left', 'right', 'flat']) {
        const st = TILT_STATES[dir];
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = `picker-option${block.params.direction === dir ? ' active' : ''}`;
        opt.innerHTML = `<span style="font-size:1.3rem">${st.icon}</span><span>${st.label}</span>`;
        opt.addEventListener('click', () => updateAndClose({ direction: dir }));
        grid.appendChild(opt);
      }
      this.els.paramBody.appendChild(grid);
    } else if (block.type === 'wait_sound') {
      const t1 = document.createElement('p');
      t1.className = 'picker-section-title';
      t1.textContent = 'โหมดเซนเซอร์เสียงจากไมโครโฟนเครื่อง (Sound Sensor Change):';
      this.els.paramBody.appendChild(t1);

      const modeGrid = document.createElement('div');
      modeGrid.className = 'picker-grid';
      const changeOpt = document.createElement('button');
      changeOpt.type = 'button';
      changeOpt.className = `picker-option${(block.params.mode || 'change') === 'change' ? ' active' : ''}`;
      changeOpt.textContent = '🎤 เสียงเปลี่ยนแปลง (ปรบมือ/พูด)';
      changeOpt.addEventListener('click', () => updateAndClose({ mode: 'change' }));
      modeGrid.appendChild(changeOpt);
      this.els.paramBody.appendChild(modeGrid);

      const t2 = document.createElement('p');
      t2.className = 'picker-section-title';
      t2.textContent = 'หรือรอจนกว่าเสียงดังเกินระดับ (1–10):';
      this.els.paramBody.appendChild(t2);

      const lvlGrid = document.createElement('div');
      lvlGrid.className = 'picker-grid';
      for (let lv = 2; lv <= 9; lv++) {
        const isActive = block.params.mode === 'louder' && (block.params.threshold ?? 5) === lv;
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = `picker-option${isActive ? ' active' : ''}`;
        opt.textContent = `ดัง ≥ ${lv}`;
        opt.addEventListener('click', () => updateAndClose({ mode: 'louder', threshold: lv }));
        lvlGrid.appendChild(opt);
      }
      this.els.paramBody.appendChild(lvlGrid);
    }

    this.openModal('param-modal');
  }

  setRunningState(running) {
    this.els.btnRun.disabled = running;
    this.els.btnStop.disabled = !running;
    if (!running) {
      this.loopIterations.clear();
      this.els.chain.querySelectorAll('.wedo-loop-group').forEach((g) => {
        g.classList.remove('loop-pulsing');
        const id = g.dataset.blockId;
        const blk = this.blocks.find((b) => b.id === id);
        const badge = g.querySelector(`[data-iter-badge="${id}"]`);
        if (badge && blk) {
          badge.textContent = blk.params?.times === 'forever' ? '∞ Forever' : `×${blk.params?.times ?? 3}`;
        }
      });
    }
  }

  triggerLoopPulse(startId, iteration) {
    if (!startId) return;
    this.loopIterations.set(startId, iteration);
    const group = this.els.chain.querySelector(`.wedo-loop-group[data-block-id="${startId}"]`);
    if (!group) return;

    const badge = group.querySelector(`[data-iter-badge="${startId}"]`);
    if (badge) {
      badge.textContent = `🔄 รอบที่ ${iteration}`;
    }

    if (iteration > 1) {
      group.classList.remove('loop-pulsing');
      // Force reflow so pulse restarts cleanly on every loop cycle
      void group.offsetWidth;
      group.classList.add('loop-pulsing');
    }
  }

  setActiveRunningBlock(blockId) {
    this.activeRunningId = blockId;

    this.els.chain.querySelectorAll('.wedo-tile, .wedo-loop-cap').forEach((el) => {
      el.classList.remove('running-active');
    });

    if (blockId) {
      const slot = this.els.chain.querySelector(`.wedo-block-slot[data-block-id="${blockId}"] .wedo-tile`);
      if (slot) {
        slot.classList.add('running-active');
        slot.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
      const loopGroup = this.els.chain.querySelector(
        `.wedo-loop-group[data-block-id="${blockId}"], .wedo-loop-group[data-loop-end-id="${blockId}"]`
      );
      if (loopGroup) {
        const cap = loopGroup.querySelector('.wedo-loop-cap');
        cap?.classList.add('running-active');
      }
    }

    // Highlight matching step in Pseudocode strip
    this.els.pseudocodeStrip?.querySelectorAll('.pseudo-chip').forEach((chip) => {
      chip.classList.toggle('active', Boolean(blockId) && chip.dataset.pseudoId === blockId);
    });
  }

  async runProgram() {
    if (this.blocks.length === 0) {
      this.onNotify('💡 แตะบล็อกคำสั่งด้านล่างมาต่อก่อนกดเล่นนะครับ');
      return;
    }
    this.hub?.playUiAction?.('start');
    this.selectedId = null;
    this.insertBeforeId = null;
    this.renderChain();
    await this.engine.run(this.blocks);
  }

  async stopProgram() {
    const wasRunning = this.engine.isRunning();
    await this.engine.stop();
    if (wasRunning) {
      this.hub?.playUiAction?.('stop');
    }
  }
}
