// Ngữ pháp riêng cho dây chuyền động cơ, dùng chú thích và điểm đặt tên như Lab Script.
const assembly = (part,finish) => [
  `PREPARE ${part}`, 'GRIP OPEN', 'MOVEJ PICK_APPROACH', 'MOVEL PICK_CONTACT',
  'GRIP CLOSE', 'MOVEL PICK_LIFT', 'MOVEJ ASSEMBLY_APPROACH', 'MOVEL ASSEMBLY_CONTACT',
  finish, 'MOVEL RETRACT'
].join('\n');
const bodies = [
  assembly('ROTOR','INSERT ROTOR'),
  assembly('CAP','PLACE CAP')+'\nMOVEJ HOME\nCLAMP ON\nPRESS START\nCLAMP OFF\nCHECK FORCE\nCHECK STROKE',
  'SCREW 1\nSCREW 3\nSCREW 2\nSCREW 4\nMOVEJ HOME\nCHECK TORQUE',
  'MOVEJ CAMERA_1\nCAMERA SCAN\nMOVEJ CAMERA_2\nCAMERA SCAN\nMOVEJ CAMERA_3\nCAMERA SCAN\nMOVEJ CAMERA_4\nCAMERA SCAN\nMOVEJ HOME\nMOTOR TEST 3\nCHECK QUALITY'
];
export const endCommand = stage => stage === 3 ? 'SORT OK_NG' : 'TRANSFER NEXT';
export const stageDefaults = bodies.map((body, stage) => `# ROBOT 0${stage + 1} · Chương trình mô phỏng\nWAIT PART\nSPEED PANEL\n${body}\n${endCommand(stage)}\n`);

export const pointName = /^[A-Z][A-Z0-9_]{0,31}$/;
const numberToken = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/;
export function programError(line, message) {
  return Object.assign(new Error(`Dòng ${line} · ${message}`), { line });
}

const common = ['WAIT PART', 'HOME', 'MOVEJ', 'MOVEL', 'SPEED', 'WAIT'];
const stationOps = [
  ['PREPARE ROTOR', 'INSERT ROTOR', 'GRIP OPEN', 'GRIP CLOSE', 'CHECK ALIGNMENT'],
  ['PREPARE CAP', 'PLACE CAP', 'GRIP OPEN', 'GRIP CLOSE', 'CLAMP ON', 'CLAMP OFF', 'PRESS START', 'CHECK FORCE', 'CHECK STROKE'],
  ['SCREW', 'CHECK TORQUE'],
  ['CAMERA SCAN', 'MOTOR TEST', 'CHECK SPEED', 'CHECK CURRENT', 'CHECK VIBRATION', 'CHECK QUALITY']
];
const fullCommands = new Set([...stationOps.flat(), 'WAIT PART', 'TRANSFER NEXT', 'SORT OK_NG'].filter(op => !['SCREW', 'MOTOR TEST'].includes(op)));

// Biên dịch và mở rộng REPEAT với giới hạn cố định, không chạy JavaScript từ văn bản.
export function compileStation(source, stage, points) {
  if (typeof source !== 'string' || source.length > 16000) throw Error('Chương trình phải là văn bản tối đa 16.000 ký tự');
  const allowed = new Set([...common, ...stationOps[stage], endCommand(stage)]);
  const root = { code: [] }, blocks = [root];
  let lastLine = 1;
  const add = (block, code, line) => {
    if (block.code.length + code.length > 512) throw programError(line, 'Vượt giới hạn 512 lệnh sau khi mở rộng REPEAT');
    block.code.push(...code);
  };
  source.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1, tokens = raw.split('#', 1)[0].trim().toUpperCase().split(/\s+/);
    const head = tokens[0], pair = tokens.slice(0, 2).join(' '), block = blocks.at(-1);
    if (!head) return;
    lastLine = line;
    const fail = message => { throw programError(line, message); };
    if (head === 'REPEAT') {
      if (tokens.length !== 2 || !/^([1-9]|1\d|20)$/.test(tokens[1]) || blocks.length > 3) fail('REPEAT cần số lần từ 1 đến 20, tối đa 3 cấp');
      blocks.push({ code: [], count: Number(tokens[1]), line });
      return;
    }
    if (head === 'END') {
      if (tokens.length !== 1 || block === root) fail('END phải đóng một khối REPEAT');
      blocks.pop();
      for (let i = 0; i < block.count; i++) add(blocks.at(-1), block.code, line);
      return;
    }
    const op = fullCommands.has(pair) || pair === 'MOTOR TEST' ? pair : head;
    if (!allowed.has(op)) fail(`Lệnh không hợp lệ cho robot này (${pair})`);
    const args = tokens.slice(op.includes(' ') ? 2 : 1);
    if (['MOVEJ', 'MOVEL', 'SPEED', 'WAIT', 'SCREW', 'MOTOR TEST'].includes(op)) {
      if (args.length !== 1) fail(`${op} cần đúng một tham số`);
    } else if (args.length) fail(`${op} không nhận tham số`);
    let value = args[0];
    if (op === 'MOVEJ' || op === 'MOVEL') {
      if (!Object.hasOwn(points, value)) fail(`Điểm công tác không tồn tại (${value})`);
      if (op === 'MOVEL' && !points[value].tcp) fail(`${value} không có tọa độ MOVEL`);
    } else if (['SPEED', 'WAIT', 'MOTOR TEST', 'SCREW'].includes(op) && !(op === 'SPEED' && value === 'PANEL')) {
      const bounds = { SPEED: [10, 200], WAIT: [0, 60], 'MOTOR TEST': [.1, 30], SCREW: [1, 4] }[op];
      if (!numberToken.test(value) || Number(value) < bounds[0] || Number(value) > bounds[1] || (op === 'SCREW' && !Number.isInteger(Number(value)))) fail(`${op} yêu cầu giá trị ${bounds.join('–')}`);
      value = Number(value);
    }
    if (block !== root && (op === 'WAIT PART' || op === endCommand(stage))) fail(`${op} phải nằm ngoài REPEAT`);
    add(block, [{ op, value, line }], line);
  });
  if (blocks.length !== 1) throw programError(blocks.at(-1).line, 'Thiếu END cho REPEAT');
  if (root.code[0]?.op !== 'WAIT PART') throw programError(root.code[0]?.line ?? 1, 'Chương trình phải bắt đầu bằng WAIT PART');
  if (root.code.at(-1)?.op !== endCommand(stage)) throw programError(lastLine, `Chương trình phải kết thúc bằng ${endCommand(stage)}`);
  const seen = new Set();
  root.code.forEach(({ op, value, line }, index) => {
    if ((op === 'WAIT PART' && index !== 0) || (op === endCommand(stage) && index !== root.code.length - 1)) throw programError(line, `${op} chỉ được dùng một lần`);
    if (op === 'SCREW' && seen.has(value)) throw programError(line, `Vít ${value} xuất hiện nhiều lần`);
    if (op === 'SCREW') seen.add(value);
  });
  const warnings = stage === 2 && seen.size !== 4 ? ['Thiếu lệnh cho một hoặc nhiều vít. Kiểm định sẽ sử dụng kết quả thực tế.'] : [];
  const ops=root.code.map(({op})=>op);
  if(stage===0&&!ops.includes('INSERT ROTOR'))warnings.push('Thiếu lệnh lắp rotor. Trạm 04 sẽ kiểm định phôi thiếu rotor.');
  if(stage===1&&ops.includes('PRESS START')&&!ops.slice(0,ops.indexOf('PRESS START')).includes('CLAMP ON'))warnings.push('Thiếu CLAMP ON trước PRESS START. Liên động sẽ từ chối ép.');
  if(stage===3&&(!ops.includes('MOTOR TEST')||ops.filter(op=>op==='CAMERA SCAN').length<4))warnings.push('Thiếu thử động cơ hoặc lượt quét. Trạm 04 sẽ xếp phôi vào NG.');
  return { code: root.code, warnings };
}
