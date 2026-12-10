// purchase-workflow-setup core: check the purchase workflow a shop / chain declares (steps, approval tiers by amount,
// who does what), dry-run it on past documents, and draft the approval workflow in the format of the open-silk /
// open-ketoan workflow runtime (`*.workflow.yaml`: states, transitions, `levels`, `sod`). Draft only: nothing is
// configured, approved or posted anywhere. Every amount, tier and tolerance comes from the user's files.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, mul, abs, cmp, str, vn, dec, ZERO } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';

export const SCHEMA = 'awesome-ke-toan/purchase-workflow-setup-result@1';
const err = (code, message) => Object.assign(new Error(message), { code });
const T = (s) => String(s ?? '').trim();

/** Steps in order. `prev`: the step whose document a document of this step references. */
export const STEPS = [
  { id: 'de-nghi', label: 'Đề nghị mua', words: ['de nghi', 'de nghi mua', 'yeu cau mua'], file: 'de-nghi' },
  { id: 'dat-hang', label: 'Đặt hàng', words: ['dat hang', 'don dat', 'don dat hang', 'po'], file: 'don-dat' },
  { id: 'nhan-hang', label: 'Nhận hàng', words: ['nhan hang', 'nhap kho', 'phieu nhap'], file: 'phieu-nhap', tolerance: true },
  { id: 'hoa-don', label: 'Hóa đơn', words: ['hoa don', 'hoa don mua', 'nhap hoa don'], file: 'hoa-don', tolerance: true },
  { id: 'thanh-toan', label: 'Thanh toán', words: ['thanh toan', 'tra tien', 'chi tien'], file: 'thanh-toan' },
  { id: 'tra-hang', label: 'Trả hàng', words: ['tra hang', 'tra ncc', 'tra lai'], file: 'tra-hang' },
];
const STEP = Object.fromEntries(STEPS.map((s) => [s.id, s]));
/** Pairs one person should not hold together (common internal-control practice, not a legal rule). A pair can be accepted with a reason. */
export const SOD_PAIRS = [['dat-hang', 'nhan-hang'], ['hoa-don', 'thanh-toan'], ['nhan-hang', 'thanh-toan']];
const stepOf = (raw) => { const f = fold(raw); return STEPS.find((s) => s.id === f.replace(/ /g, '-') || s.words.includes(f))?.id ?? null; };
const yes = (s) => /^(co|c|x|yes|y|1|dung)$/.test(fold(s));
const no = (s) => /^(khong|k|no|n|0)$/.test(fold(s));

function read(text, name, aliases, required) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(aliases).map(([k, a]) => [k, pickColumn(header, a)]));
  for (const k of required) if (!col[k]) throw err('MISSING_COLUMN', `${name}: thiếu cột ${aliases[k][0]} (thấy: ${header.join(', ')})`);
  return records.map((r, i) => ({ line: i + 2, g: (k) => (col[k] ? T(r[col[k]]) : '') })).filter((r) => Object.keys(aliases).some((k) => r.g(k)));
}

/** files: { 'quy-trinh': text, 'han-muc-duyet': text, 'phan-cong': text }. Returns the parsed config + findings. */
export function readConfig(files) {
  for (const k of ['quy-trinh', 'han-muc-duyet', 'phan-cong']) if (!files[k]) throw err('NO_DATA', `Thiếu ${k}.csv`);
  const findings = [];
  const add_ = (level, code, ref, message, action) => findings.push({ level, code, ref, message, action });

  const steps = {};
  for (const r of read(files['quy-trinh'], 'quy-trinh.csv', { step: ['Bước', 'Buoc', 'Step'], use: ['Dùng', 'Có dùng', 'Áp dụng'], tol: ['Sai lệch cho phép (%)', 'Sai lệch cho phép', 'Sai lệch (%)'], note: ['Ghi chú'] }, ['step', 'use'])) {
    const id = stepOf(r.g('step'));
    if (!id) { add_('error', 'STEP_UNKNOWN', `quy-trinh.csv:${r.line}`, `quy-trinh.csv dòng ${r.line}: bước "${r.g('step')}" không nhận ra (dùng: ${STEPS.map((s) => s.label).join(', ')})`, 'Sửa tên bước'); continue; }
    if (steps[id]) { add_('error', 'STEP_DUP', `quy-trinh.csv:${r.line}`, `quy-trinh.csv dòng ${r.line}: bước ${STEP[id].label} khai hai lần`, 'Giữ một dòng'); continue; }
    if (!yes(r.g('use')) && !no(r.g('use'))) { add_('error', 'STEP_BAD', `quy-trinh.csv:${r.line}`, `quy-trinh.csv dòng ${r.line}: cột Dùng = "${r.g('use')}" — ghi Có hoặc Không`, 'Sửa giá trị'); continue; }
    let tol = null;
    if (r.g('tol')) { const p = parseAmount(r.g('tol').replace('%', ''), { integerCurrency: false }); if (p.value === null || p.value < ZERO || cmp(p.value, dec(100)) > 0) add_('error', 'TOLERANCE_BAD', `quy-trinh.csv:${r.line}`, `quy-trinh.csv dòng ${r.line}: sai lệch "${r.g('tol')}" — ghi số phần trăm từ 0 đến 100`, 'Sửa giá trị'); else tol = p.value; }
    steps[id] = { used: yes(r.g('use')), tolerance: tol, line: r.line };
  }
  for (const s of STEPS) if (!steps[s.id]) add_('error', 'STEP_UNDECLARED', s.id, `Chưa khai bước ${s.label} (Có / Không) trong quy-trinh.csv`, 'Thêm một dòng cho bước này — skill không tự đoán');
  const used = (id) => !!steps[id]?.used;
  for (const s of STEPS.filter((x) => x.tolerance && used(x.id))) {
    const base = s.id === 'nhan-hang' ? 'dat-hang' : 'nhan-hang';
    if (used(base) && steps[s.id].tolerance === null) add_('error', 'TOLERANCE_MISSING', s.id, `Bước ${s.label}: chưa khai sai lệch cho phép so với ${STEP[base].label} — skill không dùng số mặc định`, 'Điền cột Sai lệch cho phép (%) (0 = phải khớp đúng)');
  }
  if (used('tra-hang') && !used('nhan-hang')) add_('error', 'ORDER_GAP', 'tra-hang', 'Dùng bước Trả hàng nhưng không dùng Nhận hàng — trả hàng phải dẫn tới phiếu nhập', 'Bật bước Nhận hàng hoặc tắt Trả hàng');
  if (used('thanh-toan') && !used('hoa-don')) add_('warning', 'ORDER_GAP', 'thanh-toan', 'Dùng bước Thanh toán nhưng không dùng Hóa đơn — chi tiền không đối chiếu được với hóa đơn', 'Bật bước Hóa đơn');

  // approval tiers
  const tiers = [];
  for (const r of read(files['han-muc-duyet'], 'han-muc-duyet.csv', { level: ['Cấp', 'Cap', 'Level'], role: ['Vai trò duyệt', 'Vai trò', 'Người duyệt'], from: ['Từ số tiền', 'Từ', 'Ngưỡng'] }, ['level', 'role', 'from'])) {
    const lv = Number(r.g('level')); const p = parseAmount(r.g('from'));
    if (!Number.isInteger(lv) || lv < 1 || p.value === null || p.value < ZERO || !r.g('role')) { add_('error', 'TIER_BAD', `han-muc-duyet.csv:${r.line}`, `han-muc-duyet.csv dòng ${r.line}: cấp "${r.g('level')}", vai trò "${r.g('role')}", từ số tiền "${r.g('from')}" không hợp lệ`, 'Cấp là số 1, 2, 3…; số tiền ≥ 0'); continue; }
    tiers.push({ level: lv, role: r.g('role'), from: p.value, line: r.line });
  }
  tiers.sort((a, b) => a.level - b.level);
  const approvalStep = used('de-nghi') ? 'de-nghi' : used('dat-hang') ? 'dat-hang' : null;
  if (approvalStep && !tiers.length) add_('error', 'TIER_NONE', 'han-muc-duyet', `Bước ${STEP[approvalStep].label} cần duyệt nhưng han-muc-duyet.csv chưa có cấp nào`, 'Khai ít nhất cấp 1 từ số tiền 0');
  tiers.forEach((t, i) => {
    if (t.level !== i + 1) add_('error', 'TIER_ORDER', `cấp ${t.level}`, `Các cấp phải liên tục 1, 2, 3… (thấy cấp ${t.level} ở vị trí ${i + 1})`, 'Đánh số lại cấp');
    if (i === 0 && t.from !== ZERO) add_('error', 'TIER_GAP', `cấp ${t.level}`, `Cấp 1 bắt đầu từ ${vn(t.from)} — đề nghị dưới mức này không có ai duyệt`, 'Đặt cấp 1 từ số tiền 0');
    if (i > 0 && cmp(t.from, tiers[i - 1].from) <= 0) add_('error', 'TIER_ORDER', `cấp ${t.level}`, `Cấp ${t.level} từ ${vn(t.from)} không lớn hơn cấp ${tiers[i - 1].level} (${vn(tiers[i - 1].from)})`, 'Ngưỡng phải tăng dần theo cấp');
  });

  // people
  const people = [];
  for (const r of read(files['phan-cong'], 'phan-cong.csv', { name: ['Người', 'Họ tên', 'Nhân viên'], role: ['Vai trò', 'Chức vụ'], steps: ['Bước', 'Được làm', 'Việc'], accepted: ['Kiêm nhiệm được chấp nhận', 'Chấp nhận kiêm nhiệm'] }, ['name', 'role'])) {
    const st = []; for (const x of r.g('steps').split(/[;,]/).map(T).filter(Boolean)) { const id = stepOf(x); if (id) st.push(id); else add_('error', 'STEP_UNKNOWN', `phan-cong.csv:${r.line}`, `phan-cong.csv dòng ${r.line}: bước "${x}" không nhận ra`, 'Sửa tên bước'); }
    people.push({ name: r.g('name'), role: r.g('role'), steps: st, accepted: r.g('accepted'), line: r.line });
  }
  const roleTier = (role) => Math.max(0, ...tiers.filter((t) => fold(t.role) === fold(role)).map((t) => t.level));
  for (const p of people) p.tier = roleTier(p.role); // a role of tier k may approve levels 1..k
  for (const t of tiers) if (!people.some((p) => p.tier === t.level)) add_('error', 'TIER_NO_PERSON', `cấp ${t.level}`, `Cấp ${t.level} (${t.role}): không ai trong phan-cong.csv có vai trò này`, 'Thêm người hoặc sửa tên vai trò cho khớp');
  for (const s of STEPS.filter((x) => used(x.id))) if (!people.some((p) => p.steps.includes(s.id))) add_('error', 'STEP_NO_PERSON', s.id, `Bước ${s.label}: chưa phân công ai`, 'Thêm người làm bước này');
  for (const p of people) for (const s of p.steps) if (steps[s] && !steps[s].used) add_('warning', 'STEP_NOT_USED', `${p.name}`, `${p.name} được giao bước ${STEP[s].label} nhưng quy trình không dùng bước này`, 'Bỏ khỏi phân công hoặc bật bước');
  for (const p of people) for (const [a, b] of SOD_PAIRS) if (p.steps.includes(a) && p.steps.includes(b)) {
    if (p.accepted) add_('info', 'SOD_ACCEPTED', p.name, `${p.name} kiêm ${STEP[a].label} và ${STEP[b].label} — đã chấp nhận: ${p.accepted}`, 'Giữ kiểm soát bù như đã ghi');
    else add_('warning', 'SOD_CONFLICT', p.name, `${p.name} (${p.role}) vừa ${STEP[a].label.toLowerCase()} vừa ${STEP[b].label.toLowerCase()} — một người tự khép được cả vòng`, 'Tách cho hai người, hoặc ghi lý do + kiểm soát bù ở cột Kiêm nhiệm được chấp nhận');
  }
  // sod: an approver of the top tier needed for their own request must be another person (runtime `sod: true`)
  if (approvalStep) for (const p of people.filter((x) => x.steps.includes(approvalStep))) {
    for (const t of tiers) {
      const others = people.filter((o) => o !== p && o.tier >= t.level);
      if (!others.length) { add_('error', 'SOD_DEADLOCK', p.name, `${p.name} lập ${STEP[approvalStep].label.toLowerCase()} nhưng là người duy nhất duyệt được cấp ${t.level} (từ ${vn(t.from)}) — với "người duyệt khác người lập", đề nghị của ${p.name} từ mức này không ai duyệt được`, 'Thêm người duyệt cấp này, hoặc người này không tự lập đề nghị'); break; }
    }
  }
  return { steps, tiers, people, approvalStep, findings };
}

const H = { no: ['Số', 'Số chứng từ', 'Số phiếu', 'Số hóa đơn'], date: ['Ngày'], ref: ['Tham chiếu', 'Theo chứng từ', 'Số tham chiếu'], party: ['NCC', 'Nhà cung cấp', 'Mã NCC'], amount: ['Số tiền', 'Tổng tiền', 'Thành tiền'], by: ['Người lập'], approvers: ['Người duyệt'] };
const PREV = { 'dat-hang': ['de-nghi'], 'nhan-hang': ['dat-hang'], 'hoa-don': ['nhan-hang'], 'thanh-toan': ['hoa-don'], 'tra-hang': ['nhan-hang'] };
const tierCount = (tiers, amount) => tiers.filter((t) => cmp(amount, t.from) >= 0).length;

/** history: { 'de-nghi': text, 'don-dat': text, ... } (any subset). Dry-runs the declared workflow on past documents. */
export function dryRun(cfg, history = {}) {
  const findings = []; const checks = [];
  const add_ = (level, code, ref, message, action) => findings.push({ level, code, ref, message, action });
  const docs = {};
  for (const s of STEPS) {
    if (!history[s.file]) continue;
    if (!cfg.steps[s.id]?.used) { add_('info', 'HISTORY_STEP_OFF', `${s.file}.csv`, `${s.file}.csv: quy trình không dùng bước ${s.label} — không kiểm`, ''); continue; }
    docs[s.id] = read(history[s.file], `${s.file}.csv`, H, ['no', 'amount']).map((r) => {
      const p = parseAmount(r.g('amount'));
      if (p.value === null) add_('error', 'AMOUNT_BAD', `${s.file}.csv:${r.line}`, `${s.file}.csv dòng ${r.line}: số tiền "${r.g('amount')}" không đọc được`, 'Sửa số tiền');
      return { step: s.id, no: r.g('no'), date: parseDate(r.g('date'))?.iso ?? null, ref: r.g('ref'), party: r.g('party'), amount: p.value, by: r.g('by'), approvers: r.g('approvers').split(';').map(T).filter(Boolean), line: r.line, file: `${s.file}.csv` };
    });
  }
  const person = new Map(cfg.people.map((p) => [fold(p.name), p]));
  const byNo = new Map(); for (const list of Object.values(docs)) for (const d of list) byNo.set(`${d.step}:${d.no}`, d);
  const run = (id, title, ran, why = '') => checks.push({ id, title, ran, why });

  // H1 predecessor
  for (const [step, list] of Object.entries(docs)) {
    const prevs = (PREV[step] ?? []).filter((p) => cfg.steps[p]?.used);
    if (!prevs.length) continue;
    for (const d of list) {
      if (!d.ref) { add_('error', 'PREV_MISSING', `${d.file}:${d.no}`, `${STEP[step].label} ${d.no}: không ghi chứng từ ${prevs.map((p) => STEP[p].label.toLowerCase()).join(' / ')} đi trước`, 'Quy trình mới sẽ chặn: lập chứng từ bước trước rồi tham chiếu'); continue; }
      const prev = prevs.map((p) => byNo.get(`${p}:${d.ref}`)).find(Boolean);
      if (!prev && prevs.some((p) => docs[p])) add_('error', 'PREV_NOT_FOUND', `${d.file}:${d.no}`, `${STEP[step].label} ${d.no}: tham chiếu ${d.ref} không có trong ${prevs.map((p) => `${STEP[p].file}.csv`).join(' / ')}`, 'Kiểm số tham chiếu');
      d.prev = prev ?? null;
    }
  }
  run('H1', 'Có chứng từ bước trước', Object.keys(docs).some((s) => (PREV[s] ?? []).some((p) => cfg.steps[p]?.used)));

  // H2/H3 approvals, H6 split
  const ap = cfg.approvalStep;
  if (ap && docs[ap] && cfg.tiers.length) {
    for (const d of docs[ap]) {
      if (d.amount === null) continue;
      const need = tierCount(cfg.tiers, d.amount);
      if (d.approvers.some((a) => fold(a) === fold(d.by))) add_('error', 'SELF_APPROVAL', `${d.file}:${d.no}`, `${STEP[ap].label} ${d.no}: ${d.by} tự duyệt chứng từ mình lập`, 'Quy trình mới sẽ chặn (người duyệt khác người lập)');
      if (d.approvers.length < need) add_('error', 'APPROVAL_SHORT', `${d.file}:${d.no}`, `${STEP[ap].label} ${d.no} ${vn(d.amount)}: cần ${need} cấp duyệt, chỉ có ${d.approvers.length} (${d.approvers.join(', ') || 'không ai'})`, 'Quy trình mới sẽ giữ chứng từ ở chờ duyệt tới đủ cấp');
      d.approvers.slice(0, need).forEach((a, i) => { const p = person.get(fold(a)); if (!p || p.tier < i + 1) add_('error', 'APPROVER_NO_RIGHT', `${d.file}:${d.no}`, `${STEP[ap].label} ${d.no}: ${a} duyệt cấp ${i + 1} nhưng ${p ? `vai trò ${p.role} không có quyền cấp này` : 'không có trong phan-cong.csv'}`, 'Quy trình mới sẽ không cho người này duyệt'); });
    }
    run('H2', 'Đủ cấp duyệt, người duyệt có quyền, không tự duyệt', true);
    const groups = new Map();
    for (const d of docs[ap].filter((x) => x.amount !== null && x.date)) { const k = `${fold(d.by)}|${fold(d.party)}|${d.date}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); }
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      const total = add(...g.map((d) => d.amount)); const maxEach = Math.max(...g.map((d) => tierCount(cfg.tiers, d.amount)));
      if (tierCount(cfg.tiers, total) > maxEach) add_('warning', 'SPLIT', g.map((d) => `${d.file}:${d.no}`).join(' + '), `${g.map((d) => d.no).join(' + ')}: cùng ${g[0].by}, cùng ${g[0].party}, cùng ngày, mỗi chứng từ cần ${maxEach} cấp nhưng cộng ${vn(total)} cần ${tierCount(cfg.tiers, total)} cấp — dấu hiệu chia nhỏ để né hạn mức`, 'Hỏi lý do; cân nhắc tính hạn mức theo tổng trong ngày');
    }
    run('H6', 'Chia nhỏ đề nghị để né hạn mức', true);
  } else { run('H2', 'Đủ cấp duyệt, người duyệt có quyền, không tự duyệt', false, ap ? `thiếu ${STEP[ap].file}.csv hoặc hạn mức` : 'quy trình không có bước duyệt'); run('H6', 'Chia nhỏ đề nghị để né hạn mức', false, 'như H2'); }

  // H4 tolerance
  for (const step of ['nhan-hang', 'hoa-don']) {
    const tol = cfg.steps[step]?.tolerance;
    if (!docs[step]) { run(`H4-${step}`, `${STEP[step].label} so với bước trước trong sai lệch cho phép`, false, `không có ${STEP[step].file}.csv`); continue; }
    if (tol === null || tol === undefined) { run(`H4-${step}`, `${STEP[step].label} so với bước trước trong sai lệch cho phép`, false, 'chưa khai sai lệch cho phép'); add_('info', 'CHECK_SKIPPED', step, `Chưa so ${STEP[step].label.toLowerCase()} với bước trước: chưa khai sai lệch cho phép`, 'Khai sai lệch rồi chạy lại'); continue; }
    for (const d of docs[step]) {
      if (!d.prev || d.amount === null || d.prev.amount === null || d.prev.amount === ZERO) continue;
      const diff = abs(sub(d.amount, d.prev.amount));
      if (cmp(mul(diff, dec(100)), mul(tol, d.prev.amount)) > 0) add_('warning', 'OVER_TOLERANCE', `${d.file}:${d.no}`, `${STEP[step].label} ${d.no} ${vn(d.amount)} lệch ${vn(diff)} so với ${d.prev.no} ${vn(d.prev.amount)} — quá ${str(tol)}% đã khai`, 'Quy trình mới cần duyệt ngoại lệ có lý do');
    }
    run(`H4-${step}`, `${STEP[step].label} so với bước trước trong sai lệch cho phép`, true);
  }

  // H5 returns
  if (docs['tra-hang']) {
    const returned = new Map();
    for (const d of docs['tra-hang']) if (d.prev && d.amount !== null) returned.set(d.prev, add(returned.get(d.prev) ?? ZERO, d.amount));
    for (const [rc, sum] of returned) if (rc.amount !== null && cmp(sum, rc.amount) > 0) add_('error', 'RETURN_OVER', `phieu-nhap.csv:${rc.no}`, `Trả hàng theo ${rc.no}: cộng ${vn(sum)} > phiếu nhập ${vn(rc.amount)}`, 'Kiểm lại phiếu trả');
    run('H5', 'Trả hàng không vượt phiếu nhập', true);
  } else run('H5', 'Trả hàng không vượt phiếu nhập', false, 'không có tra-hang.csv');

  // H7 people: step rights, order-receive by the same person
  for (const list of Object.values(docs)) for (const d of list) {
    if (!d.by) continue;
    const p = person.get(fold(d.by));
    if (!p) add_('warning', 'PERSON_UNKNOWN', `${d.file}:${d.no}`, `${STEP[d.step].label} ${d.no}: ${d.by} không có trong phan-cong.csv`, 'Thêm vào phân công hoặc sửa tên');
    else if (!p.steps.includes(d.step)) add_('warning', 'PERSON_NO_STEP', `${d.file}:${d.no}`, `${STEP[d.step].label} ${d.no}: ${d.by} (${p.role}) không được giao bước ${STEP[d.step].label}`, 'Quy trình mới sẽ không cho người này lập');
    if (d.prev && d.prev.by && fold(d.prev.by) === fold(d.by) && SOD_PAIRS.some(([a, b]) => (a === d.prev.step && b === d.step) || (b === d.prev.step && a === d.step)) && !p?.accepted) add_('warning', 'SAME_PERSON', `${d.file}:${d.no}`, `${d.by} lập cả ${STEP[d.prev.step].label.toLowerCase()} ${d.prev.no} và ${STEP[d.step].label.toLowerCase()} ${d.no}`, 'Tách người hoặc ghi kiểm soát bù');
  }
  run('H7', 'Người lập được giao bước; không một người khép cả cặp kiêm nhiệm', Object.keys(docs).length > 0);

  return { documents: Object.fromEntries(Object.entries(docs).map(([k, v]) => [k, v.length])), findings, checks };
}

/**
 * Draft workflow spec for the approval document, in the shape of the open-silk / open-ketoan workflow runtime
 * (packages/platform/src/core/workflow.ts: states → group, transitions with from / to / permission, or `levels`; `sod`).
 */
export function draftWorkflow(cfg, { module = 'mua-hang' } = {}) {
  const ap = cfg.approvalStep; if (!ap || !cfg.tiers.length) return null;
  const n = cfg.tiers.length;
  const pend = (i) => `cho_duyet_${i}`;
  const perm = (i) => `${module}:approve-${i}`;
  const states = { draft: { group: 'draft', label: 'Nháp' } };
  cfg.tiers.forEach((t, i) => { states[pend(i + 1)] = { group: 'pending', label: `Chờ duyệt cấp ${i + 1} (${t.role})` }; });
  Object.assign(states, { da_duyet: { group: 'approved', label: 'Đã duyệt' }, da_huy: { group: 'cancelled', label: 'Đã huỷ' } });
  const approve = n === 1
    ? { title: 'Duyệt', sod: true, from: [pend(1)], to: 'da_duyet', permission: perm(1) }
    : { title: 'Duyệt', sod: true, levels: cfg.tiers.map((t, i) => ({ from: pend(i + 1), to: i + 1 < n ? pend(i + 2) : 'da_duyet', permission: perm(i + 1), denied: `Duyệt cấp ${i + 1} cần vai trò ${t.role} trở lên` })) };
  approve.blocked = { da_duyet: 'Đã duyệt', da_huy: 'Đã huỷ', draft: 'Chưa gửi duyệt' };
  return {
    type: `${module}.${ap === 'de-nghi' ? 'purchase-request' : 'purchase-order'}`,
    label: ap === 'de-nghi' ? 'Đề nghị mua hàng' : 'Đơn đặt hàng',
    states,
    transitions: {
      submit: { title: 'Gửi duyệt', from: ['draft'], to: pend(1), permission: 'documents:write', owner: 'documents:edit-all' },
      approve,
      reject: { title: 'Trả lại', from: cfg.tiers.map((_, i) => pend(i + 1)), to: 'draft', permission: Object.fromEntries(cfg.tiers.map((_, i) => [pend(i + 1), perm(i + 1)])), requires: ['reason'] },
      cancel: { title: 'Huỷ', from: ['draft'], to: 'da_huy', permission: 'documents:write', owner: 'documents:edit-all', blocked: { '*': 'Chỉ huỷ được chứng từ nháp — trả lại trước' } },
    },
  };
}

/** Core permissions of the runtime (packages/platform/src/core/auth.ts PERMISSIONS @af5305ec): a module permission must not reuse their groups. */
export const CORE_PERMISSIONS = ['catalog:read', 'catalog:write', 'documents:read', 'documents:write', 'documents:edit-all', 'documents:bypass-date-lock', 'ledger:read', 'reports:read', 'payments:approve', 'payments:approve-final', 'periods:lock', 'settings:write', 'users:write', 'conformance:read', 'conformance:run', 'conformance:approve', 'review:read', 'devtools:read'];

/** The runtime's schema + semantic rules (workflow.ts workflowSchema / semanticErrors), restated so the draft is checked here too. */
export function lintWorkflow(s) {
  const out = []; const has = (st) => Object.hasOwn(s.states, st); const g = (st) => s.states[st]?.group;
  const prefixes = new Set(CORE_PERMISSIONS.map((p) => p.split(':')[0]));
  const permOk = (p) => CORE_PERMISSIONS.includes(p) || (/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/.test(p) && !prefixes.has(p.split(':')[0]));
  if (!/^[a-z0-9-]+\.[a-z0-9-]+$/.test(s.type)) out.push('type');
  for (const [k, v] of Object.entries(s.states)) { if (!/^[a-z][a-z0-9_]*$/.test(k)) out.push(`state ${k}`); if (!['draft', 'pending', 'approved', 'done', 'cancelled'].includes(v.group)) out.push(`group ${k}`); }
  if (!Object.values(s.states).some((x) => x.group === 'draft')) out.push('no draft');
  for (const [verb, t] of Object.entries(s.transitions)) {
    if (!/^[a-z][a-z0-9-]*$/.test(verb)) out.push(`verb ${verb}`);
    const perms = [t.permission, t.owner, ...(t.levels ?? []).map((l) => l.permission)].flatMap((p) => (p && typeof p === 'object' ? Object.values(p) : p ? [p] : []));
    for (const p of perms) if (!permOk(p)) out.push(`${verb}: quyền ${p}`);
    if (t.sod && t.owner) out.push(`${verb}: sod + owner`);
    for (const st of Object.keys(t.blocked ?? {})) if (st !== '*' && !has(st)) out.push(`${verb}.blocked ${st}`);
    if (t.levels) {
      if (t.levels.length < 2 || t.from || t.to || t.permission) out.push(`${verb}: levels`);
      t.levels.forEach((l, i) => { const nx = t.levels[i + 1]; if (!has(l.from) || !has(l.to)) out.push(`${verb}.levels[${i}] state`); if (nx && nx.from !== l.to) out.push(`${verb}.levels[${i + 1}] chain`); if (g(l.from) !== 'pending') out.push(`${verb}.levels[${i}] from pending`); if (nx && g(l.to) !== 'pending') out.push(`${verb}.levels[${i}] mid pending`); });
      if (g(t.levels.at(-1).to) !== 'approved') out.push(`${verb}: last level approved`);
      continue;
    }
    if (!t.from || !t.to || !t.permission) { out.push(`${verb}: from/to/permission`); continue; }
    for (const st of [...t.from, t.to]) if (!has(st)) out.push(`${verb}: state ${st}`);
    if (typeof t.permission === 'object') { for (const st of t.from) if (!t.permission[st]) out.push(`${verb}.permission ${st}`); for (const st of Object.keys(t.permission)) if (!t.from.includes(st)) out.push(`${verb}.permission extra ${st}`); }
    if (t.ledger) out.push(`${verb}: ledger`); // a purchase request never touches the ledger
  }
  return out;
}

const q = (s) => (/^[\p{L}\p{N} ]+$/u.test(String(s)) ? String(s) : `'${String(s).replace(/'/g, "''")}'`);
const flow = (o) => `{ ${Object.entries(o).map(([k, v]) => `${k === '*' ? "'*'" : k}: ${q(v)}`).join(', ')} }`;
/** Serialise the spec as *.workflow.yaml (only the shapes draftWorkflow produces). */
export function toYaml(s, { module = 'mua-hang', tiers = 0 } = {}) {
  const L = [
    '# DỰ THẢO do awesome-ke-toan/purchase-workflow-setup lập — chưa áp dụng. Định dạng: workflow runtime của open-silk / open-ketoan',
    `# (packages/platform/src/core/workflow.ts). Quyền ${module}:approve-1…${tiers} là tên đề xuất, phải khai trong manifest phân hệ.`,
    '# Số cấp mỗi chứng từ cần (levelsRequired) do phân hệ tính từ han-muc-duyet.json — runtime không tự tính (R-WF-6).',
    `type: ${s.type}`, `label: ${q(s.label)}`, 'states:',
    ...Object.entries(s.states).map(([k, v]) => `  ${k}: ${flow(v)}`), 'transitions:',
  ];
  for (const [verb, t] of Object.entries(s.transitions)) {
    L.push(`  ${verb}:`, `    title: ${q(t.title)}`);
    if (t.sod) L.push('    sod: true');
    if (t.from) L.push(`    from: [${t.from.join(', ')}]`);
    if (t.to) L.push(`    to: ${t.to}`);
    if (typeof t.permission === 'string') L.push(`    permission: ${t.permission}`);
    else if (t.permission) L.push('    permission:', ...Object.entries(t.permission).map(([k, v]) => `      ${k}: ${v}`));
    if (t.levels) L.push('    levels:', ...t.levels.map((l) => `      - ${flow(l)}`));
    if (t.owner) L.push(`    owner: ${t.owner}`);
    if (t.requires) L.push(`    requires: [${t.requires.join(', ')}]`);
    if (t.blocked) L.push(`    blocked: ${flow(t.blocked)}`);
  }
  return `${L.join('\n')}\n`;
}

/** Thresholds file the module would read to compute levelsRequired (proposal, not an existing open-ketoan setting). */
export function approvalThresholds(cfg, { module = 'mua-hang' } = {}) {
  if (!cfg.approvalStep || !cfg.tiers.length) return null;
  return {
    schema: 'awesome-ke-toan/purchase-approval-thresholds@1',
    note: 'DỰ THẢO. levelsRequired = số cấp có "từ số tiền" ≤ tổng tiền chứng từ. Số tiền do người dùng khai trong han-muc-duyet.csv.',
    document: STEP[cfg.approvalStep].label,
    tiers: cfg.tiers.map((t) => ({ level: t.level, role: t.role, permission: `${module}:approve-${t.level}`, from_amount: str(t.from) })),
  };
}

/** Role → permissions (draft): create steps need documents:write; a role of tier k gets approve-1..k. */
export function rolePermissions(cfg, { module = 'mua-hang' } = {}) {
  const roles = new Map();
  for (const p of cfg.people) {
    const r = roles.get(fold(p.role)) ?? { role: p.role, people: [], steps: new Set(), permissions: new Set() };
    r.people.push(p.name); for (const s of p.steps) r.steps.add(s);
    if (p.steps.some((s) => s !== 'thanh-toan')) r.permissions.add('documents:write');
    for (let i = 1; i <= p.tier; i++) r.permissions.add(`${module}:approve-${i}`);
    roles.set(fold(p.role), r);
  }
  return [...roles.values()].map((r) => ({ role: r.role, people: r.people, steps: [...r.steps].map((s) => STEP[s].label), permissions: [...r.permissions].sort() }));
}

export function buildSetup(files, history = {}, opts = {}) {
  const cfg = readConfig(files);
  const dry = dryRun(cfg, history);
  const lv = { error: 0, warning: 1, info: 2 };
  const sort = (a) => a.sort((x, y) => lv[x.level] - lv[y.level] || x.code.localeCompare(y.code) || String(x.ref).localeCompare(String(y.ref), 'vi', { numeric: true }));
  const config_findings = sort(cfg.findings); const history_findings = sort(dry.findings);
  const cnt = (a, l) => a.filter((f) => f.level === l).length;
  const ready = cnt(config_findings, 'error') === 0;
  const spec = ready ? draftWorkflow(cfg, opts) : null;
  const lint = spec ? lintWorkflow(spec) : [];
  if (lint.length) throw err('DRAFT_INVALID', `Bản dự thảo sai khuôn workflow: ${lint.join('; ')}`);
  return {
    schema: SCHEMA,
    summary: {
      steps_used: STEPS.filter((s) => cfg.steps[s.id]?.used).map((s) => s.id), tiers: cfg.tiers.length, people: cfg.people.length,
      config_errors: cnt(config_findings, 'error'), config_warnings: cnt(config_findings, 'warning'), config_infos: cnt(config_findings, 'info'),
      history_documents: Object.values(dry.documents).reduce((s, n) => s + n, 0), history_errors: cnt(history_findings, 'error'), history_warnings: cnt(history_findings, 'warning'),
      checks_not_run: dry.checks.filter((c) => !c.ran).map((c) => c.id), draft_written: !!spec,
    },
    steps: STEPS.map((s) => ({ id: s.id, label: s.label, declared: !!cfg.steps[s.id], used: !!cfg.steps[s.id]?.used, tolerance: cfg.steps[s.id]?.tolerance != null ? str(cfg.steps[s.id].tolerance) : null, people: cfg.people.filter((p) => p.steps.includes(s.id)).map((p) => p.name) })),
    tiers: cfg.tiers.map((t) => ({ level: t.level, role: t.role, from: str(t.from), people: cfg.people.filter((p) => p.tier >= t.level).map((p) => p.name) })),
    roles: rolePermissions(cfg, opts),
    config_findings, history: { documents: dry.documents, checks: dry.checks }, history_findings,
    draft: spec ? { workflow_type: spec.type, workflow: spec, workflow_yaml: toYaml(spec, { module: opts.module ?? 'mua-hang', tiers: cfg.tiers.length }), thresholds: approvalThresholds(cfg, opts) } : null,
    note: 'Dự thảo. Mọi bước, hạn mức, sai lệch là do người dùng khai; cặp kiêm nhiệm là thông lệ kiểm soát nội bộ, không phải quy định pháp luật. Skill không cấu hình phần mềm, không duyệt, không ghi sổ.',
  };
}
