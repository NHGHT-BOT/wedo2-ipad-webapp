/**
 * Ready-to-load Thai starter lessons modeled directly on the official
 * LEGO Education WeDo 2.0 Toolbox Manual (Pages 5, 7, 8).
 */

export const STARTER_LESSONS = [
  {
    id: 'linear-motor',
    icon: '🚗',
    title: 'รถวิ่งตามเวลาแล้วหยุด (ลำดับเส้นตรง)',
    level: 'คู่มือหน้า 5 (ป.1–ป.3)',
    description: 'ตั้งกำลังมอเตอร์ระดับ 8 หมุนตามเข็ม 2 วินาที หมุนกลับ 2 วินาที แล้วสั่งหยุดมอเตอร์',
    blocks: [
      { id: 'l1-1', type: 'motor_power', params: { power: 8, port: 'auto' } },
      { id: 'l1-2', type: 'motor_cw', params: { port: 'auto' } },
      { id: 'l1-3', type: 'wait_time', params: { seconds: 2 } },
      { id: 'l1-4', type: 'motor_ccw', params: { port: 'auto' } },
      { id: 'l1-5', type: 'wait_time', params: { seconds: 2 } },
      { id: 'l1-6', type: 'motor_stop', params: { port: 'auto' } },
    ],
  },
  {
    id: 'siren-forever',
    icon: '🚨',
    title: 'ไฟไซเรนกะพริบไม่รู้จบ (Loop Forever)',
    level: 'คู่มือหน้า 7 (ป.1–ป.4)',
    description: 'เรียนรู้กรอบวนซ้ำตลอดไป (Loop Forever) สลับไฟแดง-น้ำเงินพร้อมเสียงดนตรี วนซ้ำไม่หยุดจนกว่าจะกดหยุด',
    blocks: [
      { id: 'l2-1', type: 'repeat_start', params: { times: 'forever' } },
      { id: 'l2-2', type: 'led', params: { color: 9 } },
      { id: 'l2-3', type: 'sound', params: { effect: 'siren' } },
      { id: 'l2-4', type: 'wait_time', params: { seconds: 0.5 } },
      { id: 'l2-5', type: 'led', params: { color: 3 } },
      { id: 'l2-6', type: 'sound', params: { effect: 'bell' } },
      { id: 'l2-7', type: 'wait_time', params: { seconds: 0.5 } },
      { id: 'l2-8', type: 'repeat_end', params: {} },
    ],
  },
  {
    id: 'obstacle-forever',
    icon: '🛑',
    title: 'เบรกเมื่อวัตถุเข้าใกล้ (Loop Forever)',
    level: 'เซนเซอร์ระยะ (ป.3–ป.6)',
    description: 'หุ่นยนต์วิ่งไปเรื่อยๆ เมื่อพบสิ่งกีดขวางใกล้ (ระยะ ≤ 3) จะหยุด ไฟแดง ส่งเสียงเตือน แล้วพร้อมวนทำงานรอบต่อไป',
    blocks: [
      { id: 'l3-1', type: 'repeat_start', params: { times: 'forever' } },
      { id: 'l3-2', type: 'led', params: { color: 6 } },
      { id: 'l3-3', type: 'motor_power', params: { power: 7, port: 'auto' } },
      { id: 'l3-4', type: 'motor_cw', params: { port: 'auto' } },
      { id: 'l3-5', type: 'wait_distance', params: { mode: 'threshold', maxDistance: 3 } },
      { id: 'l3-6', type: 'motor_stop', params: { port: 'auto' } },
      { id: 'l3-7', type: 'led', params: { color: 9 } },
      { id: 'l3-8', type: 'sound', params: { effect: 'warning' } },
      { id: 'l3-9', type: 'wait_time', params: { seconds: 1 } },
      { id: 'l3-10', type: 'repeat_end', params: {} },
    ],
  },
  {
    id: 'tilt-manual-p8',
    icon: '🎮',
    title: 'เขย่าเพื่อเดินหน้า วางราบเพื่อหยุด (คู่มือหน้า 8)',
    level: 'เซนเซอร์เอียง (ป.4–ป.6)',
    description: 'จำลองตัวอย่างหน้า 8 ในคู่มือ: วนซ้ำตลอดไป รอเขย่าเซนเซอร์แล้วหมุนมอเตอร์ เมื่อวางราบให้หยุดพร้อมไฟสีแดง (ลองกดปุ่ม 〰 เขย่า ด้านขวา!)',
    blocks: [
      { id: 'l4-1', type: 'repeat_start', params: { times: 'forever' } },
      { id: 'l4-2', type: 'wait_tilt', params: { direction: 'shake' } },
      { id: 'l4-3', type: 'led', params: { color: 7 } },
      { id: 'l4-4', type: 'motor_power', params: { power: 8, port: 'auto' } },
      { id: 'l4-5', type: 'motor_cw', params: { port: 'auto' } },
      { id: 'l4-6', type: 'wait_tilt', params: { direction: 'flat' } },
      { id: 'l4-7', type: 'motor_stop', params: { port: 'auto' } },
      { id: 'l4-8', type: 'led', params: { color: 9 } },
      { id: 'l4-9', type: 'repeat_end', params: {} },
    ],
  },
];

export function cloneLessonBlocks(lessonId) {
  const lesson = STARTER_LESSONS.find((l) => l.id === lessonId) || STARTER_LESSONS[0];
  return lesson.blocks.map((b, idx) => ({
    id: `blk-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    type: b.type,
    params: { ...b.params },
  }));
}
