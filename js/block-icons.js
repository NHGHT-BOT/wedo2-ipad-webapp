/**
 * Authentic inline SVG illustrations modeled after the official
 * LEGO Education WeDo 2.0 Toolbox Manual (Pages 4–19).
 */

const MOTOR_BASE_SVG = `
  <g transform="translate(8, 6)">
    <!-- Motor rear white/light-gray body -->
    <path d="M12 12 L34 6 L46 14 L46 34 L24 40 L12 32 Z" fill="#f1f5f9" stroke="#334155" stroke-width="2" stroke-linejoin="round"/>
    <!-- Front face with red axle crosshole -->
    <path d="M24 18 L46 14 L46 34 L24 40 Z" fill="#cbd5e1" stroke="#334155" stroke-width="2" stroke-linejoin="round"/>
    <!-- LEGO studs on top -->
    <ellipse cx="24" cy="11" rx="4" ry="2.2" fill="#e2e8f0" stroke="#475569" stroke-width="1.4"/>
    <ellipse cx="34" cy="9" rx="4" ry="2.2" fill="#e2e8f0" stroke="#475569" stroke-width="1.4"/>
    <!-- Red axle socket -->
    <circle cx="35" cy="27" r="5" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.5"/>
    <path d="M33 27 H37 M35 25 V29" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>
    <!-- Side pin holes -->
    <circle cx="28" cy="29" r="1.8" fill="#475569"/>
    <circle cx="42" cy="25" r="1.8" fill="#475569"/>
  </g>
`;

export function getBlockSvg(type) {
  switch (type) {
    case 'start':
      return `<svg viewBox="0 0 64 64" class="wedo-svg" aria-hidden="true">
        <polygon points="20,12 52,32 20,52" fill="#16a34a" stroke="#14532d" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="23,17 45,32 23,47" fill="#22c55e" opacity="0.65"/>
      </svg>`;

    case 'motor_cw':
      return `<svg viewBox="0 0 64 64" class="wedo-svg" aria-hidden="true">
        ${MOTOR_BASE_SVG}
        <!-- Bold clockwise rotation arrow -->
        <path d="M16 42 A13 13 0 1 1 28 52" fill="none" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/>
        <path d="M16 42 A13 13 0 1 1 28 52" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
        <polygon points="29,45 35,54 24,56" fill="#ffffff" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round"/>
      </svg>`;

    case 'motor_ccw':
      return `<svg viewBox="0 0 64 64" class="wedo-svg" aria-hidden="true">
        ${MOTOR_BASE_SVG}
        <!-- Bold counter-clockwise rotation arrow -->
        <path d="M32 42 A13 13 0 1 0 20 52" fill="none" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/>
        <path d="M32 42 A13 13 0 1 0 20 52" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
        <polygon points="19,45 13,54 24,56" fill="#ffffff" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round"/>
      </svg>`;

    case 'motor_power':
      return `<svg viewBox="0 0 64 64" class="wedo-svg" aria-hidden="true">
        ${MOTOR_BASE_SVG}
        <!-- Speedometer gauge arc (Manual Page 11 #3) -->
        <path d="M10 50 A15 15 0 0 1 38 50 Z" fill="#ffffff" stroke="#0f172a" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M14 48 A11 11 0 0 1 34 48" fill="none" stroke="#94a3b8" stroke-width="2"/>
        <line x1="24" y1="49" x2="32" y2="39" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/>
        <circle cx="24" cy="49" r="3" fill="#0f172a"/>
      </svg>`;

    case 'motor_for':
      return `<svg viewBox="0 0 64 64" class="wedo-svg" aria-hidden="true">
        ${MOTOR_BASE_SVG}
        <!-- Hourglass overlay (Manual Page 11 #4) -->
        <g transform="translate(8, 25) scale(0.56)">
          <rect x="8" y="4" width="32" height="6" rx="2" fill="#334155"/>
          <rect x="8" y="48" width="32" height="6" rx="2" fill="#334155"/>
          <path d="M12 10 L36 10 L26 29 L36 48 L12 48 L22 29 Z" fill="#ffffff" stroke="#1e293b" stroke-width="3" stroke-linejoin="round"/>
          <polygon points="17,15 31,15 24,25" fill="#0ea5e9"/>
          <polygon points="24,35 32,46 16,46" fill="#0ea5e9"/>
        </g>
      </svg>`;

    case 'motor_stop':
      return `<svg viewBox="0 0 64 64" class="wedo-svg" aria-hidden="true">
        ${MOTOR_BASE_SVG}
        <!-- Bold white X with dark outline (Manual Page 12 #5) -->
        <path d="M14 36 L32 54 M32 36 L14 54" stroke="#0f172a" stroke-width="8" stroke-linecap="round"/>
        <path d="M14 36 L32 54 M32 36 L14 54" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
      </svg>`;

    case 'led':
      return `<svg viewBox="0 0 64 64" class="wedo-svg" aria-hidden="true">
        <!-- Rainbow fan rays (Manual Page 13 #1) -->
        <path d="M26 36 L10 52 L17 55 Z" fill="#ef4444"/>
        <path d="M26 36 L17 55 L25 56 Z" fill="#f97316"/>
        <path d="M26 36 L25 56 L33 55 Z" fill="#facc15"/>
        <path d="M26 36 L33 55 L41 52 Z" fill="#38bdf8"/>
        <path d="M26 36 L41 52 L47 47 Z" fill="#a855f7"/>
        <!-- White Smarthub top brick -->
        <path d="M12 22 L38 12 L54 22 L54 34 L28 44 L12 34 Z" fill="#ffffff" stroke="#334155" stroke-width="2" stroke-linejoin="round"/>
        <path d="M28 32 L54 22 L54 34 L28 44 Z" fill="#cbd5e1" stroke="#334155" stroke-width="2" stroke-linejoin="round"/>
        <!-- Green button & glowing LED -->
        <ellipse cx="36" cy="21" rx="4.5" ry="2.6" fill="#22c55e" stroke="#15803d" stroke-width="1.3"/>
        <circle cx="24" cy="28" r="4" fill="#fde047" stroke="#ca8a04" stroke-width="1.5"/>
      </svg>`;

    case 'sound':
      return `<svg viewBox="0 0 64 64" class="wedo-svg" aria-hidden="true">
        <!-- Bold white beamed musical notes (Manual Page 13 #2) -->
        <path d="M24 46 V17 L48 13 V42" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M24 23 L48 19" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round"/>
        <ellipse cx="19" cy="46" rx="7.5" ry="5.5" transform="rotate(-15 19 46)" fill="#ffffff"/>
        <ellipse cx="43" cy="42" rx="7.5" ry="5.5" transform="rotate(-15 43 42)" fill="#ffffff"/>
      </svg>`;

    case 'wait_time':
    case 'wait_distance':
    case 'wait_tilt':
    case 'wait_sound':
      return `<svg viewBox="0 0 64 64" class="wedo-svg" aria-hidden="true">
        <!-- Classic WeDo Hourglass (Manual Page 9 #4) -->
        <rect x="16" y="8" width="32" height="6" rx="2.5" fill="#475569" stroke="#1e293b" stroke-width="1.6"/>
        <rect x="16" y="50" width="32" height="6" rx="2.5" fill="#475569" stroke="#1e293b" stroke-width="1.6"/>
        <path d="M20 14 L44 14 L34 32 L44 50 L20 50 L30 32 Z" fill="#ffffff" stroke="#334155" stroke-width="2.5" stroke-linejoin="round"/>
        <polygon points="24,18 40,18 32,29" fill="#0ea5e9"/>
        <polygon points="32,37 40,48 24,48" fill="#0ea5e9"/>
        <line x1="32" y1="30" x2="32" y2="44" stroke="#0ea5e9" stroke-width="2" stroke-dasharray="2 2"/>
      </svg>`;

    case 'repeat_arch_palette':
      return `<svg viewBox="0 0 64 46" class="wedo-svg" aria-hidden="true">
        <!-- Miniature Yellow WeDo Repeat Arch (Manual Page 10 #5) -->
        <path d="M6 40 V14 Q6 5 16 5 H44 Q58 5 58 22 Q58 40 44 40 H36 V20 H18 V40 Z"
              fill="#fde047" stroke="#a16207" stroke-width="2.6" stroke-linejoin="round"/>
        <g transform="translate(36, 12) scale(0.42)">
          <path d="M12 24 A14 14 0 0 1 36 14" fill="none" stroke="#713f12" stroke-width="5" stroke-linecap="round"/>
          <polygon points="35,7 42,17 31,19" fill="#713f12"/>
          <path d="M38 26 A14 14 0 0 1 14 36" fill="none" stroke="#713f12" stroke-width="5" stroke-linecap="round"/>
          <polygon points="15,43 8,33 19,31" fill="#713f12"/>
        </g>
      </svg>`;

    case 'repeat_arrows':
      return `<svg viewBox="0 0 56 56" class="wedo-svg wedo-loop-arrows-svg" aria-hidden="true">
        <!-- Chasing double circular loop arrows (Manual Page 10 #5) -->
        <path d="M12 27 A16 16 0 0 1 39 14" fill="none" stroke="#713f12" stroke-width="7.5" stroke-linecap="round"/>
        <path d="M12 27 A16 16 0 0 1 39 14" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round"/>
        <polygon points="39,7 47,18 33,20" fill="#ffffff" stroke="#713f12" stroke-width="2.2" stroke-linejoin="round"/>

        <path d="M44 29 A16 16 0 0 1 17 42" fill="none" stroke="#713f12" stroke-width="7.5" stroke-linecap="round"/>
        <path d="M44 29 A16 16 0 0 1 17 42" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round"/>
        <polygon points="17,49 9,38 23,36" fill="#ffffff" stroke="#713f12" stroke-width="2.2" stroke-linejoin="round"/>
      </svg>`;

    default:
      return '';
  }
}

/**
 * White LEGO Sensor brick SVGs for the hanging Orange Sensor Input plugs (Manual Pages 17-18).
 */
export function getSensorPlugSvg(kind, modeOrDir) {
  if (kind === 'sound') {
    // Authentic WeDo 2.0 Sound Sensor Change icon: angled silver microphone + 3 sound waves
    return `<svg viewBox="0 0 56 28" class="sensor-plug-svg" aria-hidden="true">
      <!-- Angled microphone handle & grille -->
      <g transform="rotate(-38 20 15)">
        <rect x="6" y="12.5" width="17" height="5" rx="2.2" fill="#e2e8f0" stroke="#0c4a6e" stroke-width="1.5"/>
        <circle cx="25" cy="15" r="5.2" fill="#f8fafc" stroke="#0c4a6e" stroke-width="1.6"/>
        <line x1="23.5" y1="10.2" x2="23.5" y2="19.8" stroke="#64748b" stroke-width="1.2"/>
      </g>
      <!-- 3 curved sound waves -->
      <path d="M35 10.5 Q38.5 14 35 17.5" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M40 7.5 Q45 14 40 20.5" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M45 4.5 Q51.5 14 45 23.5" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`;
  }

  if (kind === 'distance') {
    const arrow =
      modeOrDir === 'further'
        ? `<path d="M36 16 L49 16 M44 12 L49 16 L44 20" stroke="#ffffff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
        : modeOrDir === 'any'
          ? `<path d="M35 16 L49 16 M39 12 L35 16 L39 20 M45 12 L49 16 L45 20" stroke="#ffffff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
          : `<path d="M49 16 L36 16 M41 12 L36 16 L41 20" stroke="#ffffff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

    return `<svg viewBox="0 0 56 28" class="sensor-plug-svg" aria-hidden="true">
      <!-- White Motion Sensor brick with twin eyes -->
      <rect x="5" y="7" width="26" height="15" rx="3" fill="#ffffff" stroke="#7c2d12" stroke-width="1.8"/>
      <rect x="9" y="4" width="6" height="3" rx="1" fill="#e2e8f0" stroke="#7c2d12" stroke-width="1.2"/>
      <rect x="20" y="4" width="6" height="3" rx="1" fill="#e2e8f0" stroke="#7c2d12" stroke-width="1.2"/>
      <circle cx="13" cy="14.5" r="3" fill="#0f172a"/>
      <circle cx="23" cy="14.5" r="3" fill="#0f172a"/>
      ${arrow}
    </svg>`;
  }

  // Tilt sensor brick rotated to show orientation (Manual Pages 17-18)
  const rotMap = {
    flat: 0,
    up: -20,
    down: 20,
    left: -14,
    right: 14,
    shake: -8,
  };
  const deg = rotMap[modeOrDir] ?? 0;
  const shakeWaves =
    modeOrDir === 'shake'
      ? `<path d="M7 9 Q4 14 7 19 M49 9 Q52 14 49 19" stroke="#ffffff" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
      : '';
  const dirArrow =
    modeOrDir === 'left'
      ? `<path d="M16 14 H6 M10 10 L6 14 L10 18" stroke="#ffffff" stroke-width="2.3" fill="none" stroke-linecap="round"/>`
      : modeOrDir === 'right'
        ? `<path d="M40 14 H50 M46 10 L50 14 L46 18" stroke="#ffffff" stroke-width="2.3" fill="none" stroke-linecap="round"/>`
        : modeOrDir === 'up'
          ? `<path d="M47 21 V9 M43 13 L47 9 L51 13" stroke="#ffffff" stroke-width="2.3" fill="none" stroke-linecap="round"/>`
          : modeOrDir === 'down'
            ? `<path d="M47 7 V19 M43 15 L47 19 L51 15" stroke="#ffffff" stroke-width="2.3" fill="none" stroke-linecap="round"/>`
            : '';

  return `<svg viewBox="0 0 56 28" class="sensor-plug-svg" aria-hidden="true">
    ${shakeWaves}
    <g transform="rotate(${deg} 28 15)">
      <rect x="14" y="8" width="28" height="14" rx="3" fill="#ffffff" stroke="#7c2d12" stroke-width="1.8"/>
      <rect x="18" y="5" width="7" height="3" rx="1" fill="#e2e8f0" stroke="#7c2d12" stroke-width="1.2"/>
      <rect x="31" y="5" width="7" height="3" rx="1" fill="#e2e8f0" stroke="#7c2d12" stroke-width="1.2"/>
      <rect x="22" y="13" width="12" height="4" rx="1.5" fill="#94a3b8"/>
    </g>
    ${dirArrow}
  </svg>`;
}
