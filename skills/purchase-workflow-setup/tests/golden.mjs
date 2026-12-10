// Golden cases. Sample chain of 2 shops (DỮ LIỆU MẪU). Every tier amount and tolerance is a sample value the sample owner
// typed in cau-hinh/, not a rule. Worked by hand:
//   Config: Trả hàng not declared → STEP_UNDECLARED; Hóa đơn used with Nhận hàng but no tolerance → TOLERANCE_MISSING;
//   Chủ Mẫu requests and is the only tier-3 approver → SOD_DEADLOCK (sod: approver ≠ creator); Bình orders and receives →
//   SOD_CONFLICT; Chi records invoices and pays, accepted with a reason → SOD_ACCEPTED.
//   History (21 documents): tiers 0 / 20.000.000 / 100.000.000 →
//     DN002 35.000.000 needs 2 levels, 1 approver → APPROVAL_SHORT · DN003 Bình approves own → SELF_APPROVAL
//     DN004 15.000.000 + DN005 9.000.000 same An / NCC03 / day = 24.000.000 needs 2 levels, each needs 1 → SPLIT
//     DN007 approved by Chi (Kế toán, no tier) → APPROVER_NO_RIGHT · PO003 no reference → PREV_MISSING
//     PO006 → DN099 unknown → PREV_NOT_FOUND, and An is not given Đặt hàng → PERSON_NO_STEP
//     PN002 36.050.000 vs PO002 35.000.000: 1.050.000 × 100 = 105.000.000 > 2 × 35.000.000 = 70.000.000 → OVER_TOLERANCE
//     PN003 15.200.000 vs PO004 15.000.000: 20.000.000 ≤ 30.000.000 → within; but Bình made PO004 and PN003 → SAME_PERSON
//     1C26TAA-104 no reference → PREV_MISSING · invoices vs receipts not compared (no tolerance) → CHECK_SKIPPED
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, existsSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { buildSetup, draftWorkflow, lintWorkflow, toYaml, readConfig } from '../scripts/workflow.mjs';
import { sheets, TEMPLATES } from '../scripts/purchase-setup.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const C = join(dir, 'cau-hinh'); const L = join(dir, 'lich-su');
const rd = (d) => Object.fromEntries(readdirSync(d).map((n) => [n.replace(/\.csv$/, ''), readFileSync(join(d, n), 'utf8')]));
export const fixtures = [...readdirSync(C).map((n) => join(C, n)), ...readdirSync(L).map((n) => join(L, n))];
const CFG = rd(C); const HIST = rd(L);
const R = buildSetup(CFG, HIST);
const FIXED = {
  ...CFG,
  'quy-trinh': 'Bước,Dùng,Sai lệch cho phép (%)\nĐề nghị mua,Có,\nĐặt hàng,Có,\nNhận hàng,Có,2\nHóa đơn,Có,0\nThanh toán,Có,\nTrả hàng,Không,\n',
  'phan-cong': CFG['phan-cong'].replace('Chủ Mẫu,Chủ chuỗi,Đề nghị mua,', 'Chủ Mẫu,Chủ chuỗi,,'),
};
const codes = (list) => list.map((f) => [f.level, f.code, f.ref]);
const cfgCodes = (over) => codes(readConfig({ ...FIXED, ...over }).findings);
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const cli = join(root, 'scripts', 'purchase-setup.mjs');
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const treeSha = (d) => readdirSync(d, { recursive: true }).filter((n) => n.endsWith('.csv')).sort().map((n) => `${n}:${sha(join(d, n))}`).join('|');
const H = 'Số,Ngày,Tham chiếu,NCC,Số tiền,Người lập,Người duyệt\n';

export const cases = [
  { id: 'PW-01', title: 'Mẫu: 5 bước dùng, 3 cấp, 5 người; cấu hình 3 lỗi 1 cảnh báo; chạy thử 21 chứng từ: 6 sẽ bị chặn, 4 cần xem; chưa lập dự thảo', critical: true, run: () => R.summary, checks: [
    ['cấu hình', (s) => [s.steps_used.join(' '), s.tiers, s.people, s.config_errors, s.config_warnings, s.config_infos], ['de-nghi dat-hang nhan-hang hoa-don thanh-toan', 3, 5, 3, 1, 1]],
    ['chạy thử', (s) => [s.history_documents, s.history_errors, s.history_warnings, s.checks_not_run.join(' '), s.draft_written], [21, 6, 4, 'H4-hoa-don H5', false]],
  ] },
  { id: 'PW-02', title: 'Cấu hình: chưa khai bước, thiếu sai lệch (không số mặc định), người duyệt duy nhất tự đề nghị, kiêm nhiệm có / không chấp nhận', critical: true, run: () => codes(R.config_findings), checks: [
    ['vấn đề', (x) => x, [['error', 'SOD_DEADLOCK', 'Chủ Mẫu'], ['error', 'STEP_UNDECLARED', 'tra-hang'], ['error', 'TOLERANCE_MISSING', 'hoa-don'], ['warning', 'SOD_CONFLICT', 'NV Mẫu Bình'], ['info', 'SOD_ACCEPTED', 'NV Mẫu Chi']]],
    ['lời nhắn', () => R.config_findings[0].message.includes('cấp 3 (từ 100.000.000)'), true],
  ] },
  { id: 'PW-03', title: 'Chạy thử trên chứng từ cũ: thiếu cấp duyệt, tự duyệt, người duyệt không có quyền, thiếu / sai chứng từ trước, lệch quá sai lệch, chia nhỏ né hạn mức, một người khép vòng', critical: true, run: () => codes(R.history_findings), checks: [
    ['vấn đề', (x) => x, [
      ['error', 'APPROVAL_SHORT', 'de-nghi.csv:DN002'], ['error', 'APPROVER_NO_RIGHT', 'de-nghi.csv:DN007'], ['error', 'PREV_MISSING', 'don-dat.csv:PO003'], ['error', 'PREV_MISSING', 'hoa-don.csv:1C26TAA-104'], ['error', 'PREV_NOT_FOUND', 'don-dat.csv:PO006'], ['error', 'SELF_APPROVAL', 'de-nghi.csv:DN003'],
      ['warning', 'OVER_TOLERANCE', 'phieu-nhap.csv:PN002'], ['warning', 'PERSON_NO_STEP', 'don-dat.csv:PO006'], ['warning', 'SAME_PERSON', 'phieu-nhap.csv:PN003'], ['warning', 'SPLIT', 'de-nghi.csv:DN004 + de-nghi.csv:DN005'],
      ['info', 'CHECK_SKIPPED', 'hoa-don']]],
    ['số', () => [R.history_findings.find((f) => f.code === 'OVER_TOLERANCE').message.includes('lệch 1.050.000'), R.history_findings.find((f) => f.code === 'SPLIT').message.includes('cộng 24.000.000 cần 2 cấp')], [true, true]],
  ] },
  { id: 'PW-04', title: 'Cấp duyệt: vai trò cấp cao duyệt được cấp thấp; quyền dự thảo theo vai trò', critical: true, run: () => R, checks: [
    ['cấp', (r) => r.tiers.map((t) => [t.level, t.from, t.people.join(', ')]), [[1, '0', 'NV Mẫu Bình, NV Mẫu Dũng, Chủ Mẫu'], [2, '20000000', 'NV Mẫu Dũng, Chủ Mẫu'], [3, '100000000', 'Chủ Mẫu']]],
    ['quyền', (r) => r.roles.map((x) => `${x.role}: ${x.permissions.join(' ')}`), ['Nhân viên kho: documents:write', 'Cửa hàng trưởng: documents:write mua-hang:approve-1', 'Kế toán: documents:write', 'Quản lý vùng: documents:write mua-hang:approve-1 mua-hang:approve-2', 'Chủ chuỗi: documents:write mua-hang:approve-1 mua-hang:approve-2 mua-hang:approve-3']],
  ] },
  { id: 'PW-05', title: 'Cấu hình hết lỗi → dự thảo workflow đúng khuôn runtime (levels nối tiếp, sod, trả lại cần lý do), bảng ngưỡng; --phan-he đổi tiền tố', critical: true, run: () => ({ r: buildSetup(FIXED, HIST), k: buildSetup(FIXED, {}, { module: 'kho-moi' }) }), checks: [
    ['đã lập', ({ r }) => [r.summary.config_errors, r.summary.draft_written, r.draft.workflow_type], [0, true, 'mua-hang.purchase-request']],
    ['đúng khuôn', ({ r }) => lintWorkflow(r.draft.workflow), []],
    ['cấp', ({ r }) => r.draft.workflow.transitions.approve.levels.map((l) => `${l.from}>${l.to}@${l.permission}`), ['cho_duyet_1>cho_duyet_2@mua-hang:approve-1', 'cho_duyet_2>cho_duyet_3@mua-hang:approve-2', 'cho_duyet_3>da_duyet@mua-hang:approve-3']],
    ['tách nhiệm, lý do', ({ r }) => [r.draft.workflow.transitions.approve.sod, r.draft.workflow.transitions.reject.requires], [true, ['reason']]],
    ['yaml', ({ r }) => ['type: mua-hang.purchase-request', '    sod: true', "      - { from: 'cho_duyet_3', to: 'da_duyet', permission: 'mua-hang:approve-3', denied: Duyệt cấp 3 cần vai trò Chủ chuỗi trở lên }", '    requires: [reason]'].every((l) => r.draft.workflow_yaml.split('\n').includes(l)), true],
    ['ngưỡng', ({ r }) => r.draft.thresholds.tiers.map((t) => `${t.level}:${t.from_amount}:${t.permission}`), ['1:0:mua-hang:approve-1', '2:20000000:mua-hang:approve-2', '3:100000000:mua-hang:approve-3']],
    ['tiền tố', ({ k }) => [k.draft.workflow.type, lintWorkflow(k.draft.workflow)], ['kho-moi.purchase-request', []]],
  ] },
  { id: 'PW-06', title: 'Một cấp duyệt → chuyển thường (không levels); không có bước đề nghị → duyệt đơn đặt hàng; bộ kiểm khuôn bắt lỗi', critical: true, run: () => {
    const one = draftWorkflow(readConfig({ ...FIXED, 'han-muc-duyet': 'Cấp,Vai trò duyệt,Từ số tiền\n1,Chủ chuỗi,0\n' }));
    const po = draftWorkflow(readConfig({ ...FIXED, 'quy-trinh': FIXED['quy-trinh'].replace('Đề nghị mua,Có', 'Đề nghị mua,Không') }));
    const bad = draftWorkflow(readConfig(FIXED));
    bad.transitions.approve.levels[1].from = 'cho_duyet_1'; bad.transitions.submit.permission = 'documents:approve-1'; bad.transitions.cancel.sod = true;
    return { one, po, bad };
  }, checks: [
    ['một cấp', ({ one }) => [one.transitions.approve.levels, one.transitions.approve.to, lintWorkflow(one), toYaml(one).includes('levels:')], [undefined, 'da_duyet', [], false]],
    ['đơn đặt', ({ po }) => [po.type, po.label], ['mua-hang.purchase-order', 'Đơn đặt hàng']],
    ['bắt lỗi', ({ bad }) => lintWorkflow(bad), ['submit: quyền documents:approve-1', 'approve.levels[1] chain', 'cancel: sod + owner']],
  ] },
  { id: 'PW-07', title: 'Sai lệch cho phép: đúng bằng ngưỡng không báo, vượt 1 đồng thì báo; 0% thì lệch là báo', critical: true, run: () => {
    const hist = (amt) => ({ 'de-nghi': `${H}D1,01/03/2026,,N1,100.000.000,NV Mẫu An,NV Mẫu Bình; NV Mẫu Dũng; Chủ Mẫu\n`, 'don-dat': `${H}P1,02/03/2026,D1,N1,100.000.000,NV Mẫu Dũng\n`, 'phieu-nhap': `${H}R1,03/03/2026,P1,N1,${amt},NV Mẫu An\n`, 'hoa-don': `${H}I1,04/03/2026,R1,N1,${amt},NV Mẫu Chi\n` });
    const f = (amt, cfg = FIXED) => buildSetup(cfg, hist(amt)).history_findings.filter((x) => x.code === 'OVER_TOLERANCE').map((x) => x.ref);
    return [f('102.000.000'), f('102.000.001'), f('98.000.000'), f('97.999.999')];
  }, checks: [
    ['ngưỡng 2% / 0%', (x) => x, [[], ['phieu-nhap.csv:R1'], [], ['phieu-nhap.csv:R1']]],
  ] },
  { id: 'PW-08', title: 'Hạn mức sai: cấp 1 không từ 0, ngưỡng không tăng, cấp không liên tục, vai trò không ai giữ, không có cấp; bước / giá trị lạ', critical: true, run: () => ({
    gap: cfgCodes({ 'han-muc-duyet': 'Cấp,Vai trò duyệt,Từ số tiền\n1,Cửa hàng trưởng,1.000.000\n2,Quản lý vùng,500.000\n4,Giám đốc,900.000.000\n' }),
    none: cfgCodes({ 'han-muc-duyet': 'Cấp,Vai trò duyệt,Từ số tiền\n' }),
    bad: cfgCodes({ 'quy-trinh': FIXED['quy-trinh'].replace('Nhận hàng,Có,2', 'Nhận hàng,Có,150').replace('Thanh toán,Có,', 'Thanh toán,có lẽ,') + 'Kiểm kê,Có,\n' }),
    col: thrown(() => readConfig({ ...FIXED, 'phan-cong': 'Tên,Chức vụ\nA,B\n' })),
    miss: thrown(() => readConfig({ ...FIXED, 'phan-cong': '' })),
    eq: cfgCodes({ 'han-muc-duyet': 'Cấp,Vai trò duyệt,Từ số tiền\n1,Cửa hàng trưởng,0\n2,Quản lý vùng,0\n3,Chủ chuỗi,100.000.000\n' }).filter((c) => c[1].startsWith('TIER')),
    edge: ['20.000.000', '19.999.999'].map((a) => buildSetup(FIXED, { 'de-nghi': `${H}D1,01/03/2026,,N1,${a},NV Mẫu An,NV Mẫu Bình\n` }).history_findings.map((f) => f.code)),
  }), checks: [
    ['ngưỡng bằng nhau', ({ eq }) => eq, [['error', 'TIER_ORDER', 'cấp 2']]],
    ['đúng bằng ngưỡng cấp 2 cần 2 cấp', ({ edge }) => edge, [['APPROVAL_SHORT'], []]],
    ['hạn mức', ({ gap }) => gap.filter((c) => c[1].startsWith('TIER')), [['error', 'TIER_GAP', 'cấp 1'], ['error', 'TIER_ORDER', 'cấp 2'], ['error', 'TIER_ORDER', 'cấp 4'], ['error', 'TIER_NO_PERSON', 'cấp 4']]],
    ['không cấp', ({ none }) => none.map((c) => c[1]).filter((c) => !c.startsWith('SOD')), ['TIER_NONE']],
    ['giá trị lạ', ({ bad }) => bad.map((c) => c[1]).filter((c) => !c.startsWith('SOD')), ['TOLERANCE_BAD', 'STEP_BAD', 'STEP_UNKNOWN', 'STEP_UNDECLARED', 'TOLERANCE_MISSING']],
    ['dừng', ({ col, miss }) => [col, miss], ['MISSING_COLUMN', 'NO_DATA']],
  ] },
  { id: 'PW-09', title: 'Phân công: bước không ai làm, giao bước không dùng, trả hàng không có nhận hàng, thanh toán không có hóa đơn', critical: true, run: () => cfgCodes({
    'quy-trinh': 'Bước,Dùng,Sai lệch cho phép (%)\nĐề nghị mua,Có,\nĐặt hàng,Có,\nNhận hàng,Không,\nHóa đơn,Không,\nThanh toán,Có,\nTrả hàng,Có,\n',
  }), checks: [
    ['vấn đề', (x) => x, [['error', 'ORDER_GAP', 'tra-hang'], ['warning', 'ORDER_GAP', 'thanh-toan'], ['error', 'STEP_NO_PERSON', 'tra-hang'], ['warning', 'STEP_NOT_USED', 'NV Mẫu An'], ['warning', 'STEP_NOT_USED', 'NV Mẫu Bình'], ['warning', 'STEP_NOT_USED', 'NV Mẫu Chi'], ['warning', 'SOD_CONFLICT', 'NV Mẫu Bình'], ['info', 'SOD_ACCEPTED', 'NV Mẫu Chi']]],
  ] },
  { id: 'PW-10', title: 'Trả hàng cộng dồn vượt phiếu nhập; file của bước không dùng thì không kiểm; chia nhỏ chỉ tính cùng người, cùng NCC, cùng ngày', critical: true, run: () => {
    const cfg = { ...FIXED, 'quy-trinh': FIXED['quy-trinh'].replace('Trả hàng,Không', 'Trả hàng,Có'), 'phan-cong': FIXED['phan-cong'].replace('Nhận hàng,', 'Nhận hàng; Trả hàng,') };
    const ret = buildSetup(cfg, { 'phieu-nhap': `${H}R1,03/03/2026,,N1,10.000.000,NV Mẫu An\n`, 'tra-hang': `${H}T1,05/03/2026,R1,N1,6.000.000,NV Mẫu An\nT2,06/03/2026,R1,N1,4.000.001,NV Mẫu An\n` });
    const off = buildSetup(FIXED, { 'tra-hang': `${H}T1,05/03/2026,R1,N1,6.000.000,NV Mẫu An\n` });
    const split = buildSetup(FIXED, { 'de-nghi': `${H}A,10/03/2026,,N1,15.000.000,NV Mẫu An,NV Mẫu Bình\nB,10/03/2026,,N2,15.000.000,NV Mẫu An,NV Mẫu Bình\nC,11/03/2026,,N1,15.000.000,NV Mẫu An,NV Mẫu Bình\nD,10/03/2026,,N1,15.000.000,NV Mẫu Bình,NV Mẫu Dũng\n` });
    return { ret, off, split };
  }, checks: [
    ['trả vượt', ({ ret }) => ret.history_findings.filter((f) => f.code === 'RETURN_OVER').map((f) => f.message), ['Trả hàng theo R1: cộng 10.000.001 > phiếu nhập 10.000.000']],
    ['bước tắt', ({ off }) => codes(off.history_findings), [['info', 'HISTORY_STEP_OFF', 'tra-hang.csv']]],
    ['không chia nhỏ', ({ split }) => split.history_findings.filter((f) => f.code === 'SPLIT').length, 0],
  ] },
  { id: 'PW-11', title: 'Excel: 7 sheet; còn lỗi thì không có thư mục dự thảo (bản cũ bị xóa); hết lỗi thì có YAML + ngưỡng + quyền kèm SHA-256', critical: true, run: () => {
    const out = mkdtempSync(join(tmpdir(), 'pw-'));
    const fixed = join(out, 'cfg'); mkdirSync(fixed); for (const [k, t] of Object.entries(FIXED)) writeFileSync(join(fixed, `${k}.csv`), t);
    const a = spawnSync(process.execPath, [cli, fixed, '--out', join(out, 'kq')], { encoding: 'utf8' });
    const had = readdirSync(join(out, 'kq', 'ban-du-thao')).sort();
    const readme = JSON.parse(readFileSync(join(out, 'kq', 'ban-du-thao', 'README.json'), 'utf8'));
    const yamlSha = createHash('sha256').update(readFileSync(join(out, 'kq', 'ban-du-thao', 'mua-hang.purchase-request.workflow.yaml'))).digest('hex');
    const b = spawnSync(process.execPath, [cli, C, '--out', join(out, 'kq')], { encoding: 'utf8' });
    return { a, b, had, readme, yamlSha, gone: !existsSync(join(out, 'kq', 'ban-du-thao')), sh: sheets(R) };
  }, checks: [
    ['sheet', ({ sh }) => sh.map((x) => `${x.name}:${x.rows.length}`), ['Tong hop:7', 'Buoc:6', 'Han muc duyet:3', 'Phan quyen:5', 'Cau hinh:5', 'Chay thu:11', 'Kiem tra:7']],
    ['dự thảo', ({ a, had, readme, yamlSha }) => [a.status, had, readme.files.find((f) => f.file.endsWith('.yaml')).sha256 === yamlSha, readme.status.startsWith('DỰ THẢO')], [0, ['README.json', 'han-muc-duyet.json', 'mua-hang.purchase-request.workflow.yaml', 'phan-quyen.json'], true, true]],
    ['còn lỗi thì xóa bản cũ', ({ b, gone }) => [b.status, gone], [0, true]],
  ] },
  { id: 'PW-12', title: 'CLI: mẫu trống không có số tiền / sai lệch mặc định và không ghi đè; thiếu file / --out trong thư mục đầu vào → exit 2; không sửa đầu vào', critical: true, run: () => {
    const before = treeSha(dir);
    const out = mkdtempSync(join(tmpdir(), 'pw-'));
    const tpl = spawnSync(process.execPath, [cli, '--mau', join(out, 'mau')], { encoding: 'utf8' });
    const again = spawnSync(process.execPath, [cli, '--mau', join(out, 'mau')], { encoding: 'utf8' });
    const empty = join(out, 'trong'); mkdirSync(empty);
    const missing = spawnSync(process.execPath, [cli, empty], { encoding: 'utf8' });
    const inside = spawnSync(process.execPath, [cli, C, '--lich-su', L, '--out', join(L, 'kq')], { encoding: 'utf8' });
    const ok = spawnSync(process.execPath, [cli, C, '--lich-su', L, '--out', join(out, 'kq')], { encoding: 'utf8' });
    const qt = readFileSync(join(out, 'mau', 'quy-trinh.csv'), 'utf8');
    return { tpl, again, missing, inside, ok, qt, hm: readFileSync(join(out, 'mau', 'han-muc-duyet.csv'), 'utf8'), same: treeSha(dir) === before, kq: existsSync(join(L, 'kq')) };
  }, checks: [
    ['exit', ({ tpl, again, missing, inside, ok }) => [tpl.status, again.status, missing.status, inside.status, ok.status], [0, 2, 2, 2, 0]],
    ['mẫu', ({ qt, hm }) => [qt.split(/\r?\n/).filter(Boolean).length, /\d/.test(qt.split(/\r?\n/).slice(1).join('')), hm.replace(/^﻿/, '').trim().split(/\r?\n/)[1]], [7, false, '1,,0']],
    ['không sửa', ({ same, kq }) => [same, kq], [true, false]],
    ['mẫu khớp TEMPLATES', ({ qt }) => qt.replace(/^﻿/, '').startsWith(TEMPLATES['quy-trinh'][0].join(',')), true],
  ] },
];
