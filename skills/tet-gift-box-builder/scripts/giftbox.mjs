// tet-gift-box-builder core: stock list + box recipes (BOM) → cost per box, max buildable boxes,
// bottleneck, shortages for a target, suggested price, sensitivity, shared-stock plan check.
// Read-only planning. Never invents a cost, a stock figure or a VAT rate.
import { parseCsv, toRecords, pickColumn } from './_lib/csv.mjs';
import { dec, parseAmount, add, sub, mul, div, round, floorDiv, str, cmp, ZERO, isDecString } from './_lib/decimal.mjs';

const ONE = dec('1');
const HUNDRED = dec('100');

const COLS = {
  sku: ['Mã hàng', 'Mã SKU', 'SKU', 'Mã', 'Item code'],
  name: ['Tên hàng', 'Tên sản phẩm', 'Tên', 'Name'],
  unit: ['ĐVT', 'Đơn vị tính', 'Đơn vị', 'Unit'],
  on_hand: ['Tồn kho', 'Số lượng tồn', 'Tồn', 'On hand', 'Qty'],
  unit_cost: ['Giá vốn', 'Đơn giá vốn', 'Giá nhập', 'Unit cost', 'Cost'],
};

export function readStock(text) {
  const { header, records } = toRecords(parseCsv(text));
  const col = Object.fromEntries(Object.entries(COLS).map(([k, a]) => [k, pickColumn(header, a)]));
  const issues = [];
  for (const k of ['sku', 'on_hand']) if (!col[k]) issues.push({ code: 'COLUMN_NOT_FOUND', severity: 'error', message: `Không tìm thấy cột ${k} trong file tồn kho` });
  const stock = new Map();
  if (issues.length) return { stock, issues };
  for (const r of records) {
    const sku = r[col.sku];
    if (!sku) continue;
    if (stock.has(sku)) { issues.push({ code: 'DUPLICATE_SKU', severity: 'error', sku, message: `Mã ${sku} xuất hiện nhiều lần trong file tồn (dòng ${r._line}) — gộp hoặc sửa trước` }); continue; }
    const q = parseAmount(r[col.on_hand], { integerCurrency: false });
    const c = col.unit_cost ? parseAmount(r[col.unit_cost], { integerCurrency: true }) : { value: null };
    if (q.error) issues.push({ code: 'BAD_NUMBER', severity: 'error', sku, message: `Dòng ${r._line}: ${q.error}` });
    if (q.value !== null && q.value < 0n) issues.push({ code: 'NEGATIVE_STOCK', severity: 'warning', sku, message: `Tồn âm ${str(q.value)} — tính như 0, kiểm tra kho` });
    stock.set(sku, { sku, name: r[col.name] ?? '', unit: r[col.unit] ?? '', on_hand: q.value, unit_cost: c.error ? null : c.value, line: r._line });
  }
  return { stock, issues };
}

function decOf(v, field, issues, { required = false, def = null } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) issues.push({ code: 'MISSING_FIELD', severity: 'error', field, message: `Thiếu ${field}` });
    return def;
  }
  if (!isDecString(String(v))) { issues.push({ code: 'BAD_NUMBER', severity: 'error', field, message: `${field} không phải số: ${v}` }); return def; }
  return dec(String(v));
}

/** Round up to a multiple of `step` đồng. */
function ceilTo(v, step) {
  if (step === ZERO) return v;
  const q = v / step;
  return (v % step === ZERO ? q : q + 1n) * step;
}

export function buildBox(box, stock, opts = {}) {
  const issues = [];
  const method = [];
  const lines = [];
  let costComplete = true;
  let material = ZERO;
  let maxBoxes = null;
  const bottleneck = [];
  for (const [i, c] of (box.components ?? []).entries()) {
    const f = `${box.code}.components[${i}]`;
    const qty = decOf(c.qty, `${f}.qty`, issues, { required: true });
    const factor = decOf(c.per_stock_unit, `${f}.per_stock_unit`, issues, { def: ONE });
    const waste = decOf(c.waste_percent, `${f}.waste_percent`, issues, { def: ZERO });
    if (qty === null) continue;
    if (factor <= ZERO) { issues.push({ code: 'BAD_CONVERSION', severity: 'error', field: `${f}.per_stock_unit`, message: 'Hệ số quy đổi phải > 0' }); continue; }
    const effQty = mul(qty, add(ONE, div(waste, HUNDRED)));
    const s = stock.get(c.sku);
    if (!s) issues.push({ code: 'SKU_NOT_IN_STOCK', severity: 'error', sku: c.sku, message: `Mã ${c.sku} không có trong file tồn — không tính được số bộ` });
    const available = s && s.on_hand !== null ? mul(s.on_hand < 0n ? ZERO : s.on_hand, factor) : ZERO;
    const unitCost = s && s.unit_cost !== null ? div(s.unit_cost, factor) : null;
    if (unitCost === null) {
      costComplete = false;
      if (s) issues.push({ code: 'MISSING_COST', severity: 'error', sku: c.sku, message: `Mã ${c.sku} chưa có giá vốn — không tự điền; bổ sung giá vốn để tính giá bộ` });
    }
    const lineCost = unitCost === null ? null : mul(effQty, unitCost);
    if (lineCost !== null) material = add(material, lineCost);
    const canBuild = s ? floorDiv(available, effQty) : 0n;
    if (maxBoxes === null || canBuild < maxBoxes) { maxBoxes = canBuild; bottleneck.length = 0; bottleneck.push(c.sku); }
    else if (canBuild === maxBoxes) bottleneck.push(c.sku);
    if (factor !== ONE) method.push(`${c.sku}: 1 ${s?.unit || 'đơn vị tồn'} = ${str(factor)} ${c.unit || 'đơn vị thành phần'}`);
    if (waste !== ZERO) method.push(`${c.sku}: hao hụt ${str(waste)}% → dùng ${str(effQty)} ${c.unit || ''}/bộ`);
    lines.push({ sku: c.sku, name: s?.name ?? null, qty_per_box: str(qty), effective_qty_per_box: str(effQty), unit: c.unit ?? s?.unit ?? null, available_in_component_unit: str(available), unit_cost: unitCost === null ? null : str(unitCost, 2), line_cost: lineCost === null ? null : str(lineCost, 2), can_build: canBuild.toString(), _eff: effQty, _avail: available, _cost: unitCost, _factor: factor, _stockUnit: s?.unit ?? null });
  }
  let extras = ZERO;
  const extraLines = (box.extra_costs ?? []).map((e, i) => {
    const v = decOf(e.amount, `${box.code}.extra_costs[${i}].amount`, issues, { required: true });
    if (v !== null) extras = add(extras, v);
    return { name: e.name, amount: v === null ? null : str(v) };
  });
  const costPerBox = costComplete ? round(add(material, extras), 0) : null;
  if (costComplete) method.push('Giá vốn bộ = Σ(SL thành phần × (1 + hao hụt) × giá vốn đơn vị thành phần) + chi phí thêm; làm tròn đến đồng (half-up)');

  // Target quantity → shortages
  const target = box.target_quantity !== undefined ? BigInt(box.target_quantity) : null;
  const shortages = [];
  if (target !== null) {
    for (const l of lines) {
      const need = mul(l._eff, dec(target));
      const short = sub(need, l._avail);
      if (short > ZERO) {
        const stockUnitsToBuy = floorDiv(add(short, sub(l._factor, dec('0.000001'))), l._factor); // ceil in stock units
        shortages.push({ sku: l.sku, need: str(need), available: str(l._avail), short: str(short), unit: l.unit, buy_in_stock_unit: stockUnitsToBuy.toString(), stock_unit: l._stockUnit, est_cost: l._cost === null ? null : str(round(mul(short, l._cost), 0)) });
      }
    }
  }

  // Pricing
  let pricing = null;
  const p = box.pricing ?? {};
  if (costPerBox !== null && (p.target_margin_percent !== undefined || p.price_incl_vat !== undefined)) {
    const vat = p.vat_percent === undefined ? null : decOf(p.vat_percent, `${box.code}.pricing.vat_percent`, issues);
    const step = dec(String(p.round_to ?? '1000'));
    const vatMul = vat === null ? ONE : add(ONE, div(vat, HUNDRED));
    let priceIncl;
    let suggested = null;
    if (p.price_incl_vat !== undefined) priceIncl = dec(String(p.price_incl_vat));
    else {
      const m = decOf(p.target_margin_percent, `${box.code}.pricing.target_margin_percent`, issues);
      if (m >= HUNDRED) { issues.push({ code: 'BAD_MARGIN', severity: 'error', message: 'Biên lãi mục tiêu phải < 100%' }); }
      else {
        suggested = div(costPerBox, sub(ONE, div(m, HUNDRED)));
        priceIncl = ceilTo(round(mul(suggested, vatMul), 0), step);
      }
    }
    if (priceIncl !== undefined) {
      const priceEx = round(div(priceIncl, vatMul), 0);
      const margin = div(mul(sub(priceEx, costPerBox), HUNDRED), priceEx);
      const sens = [-10, -5, 5, 10].map((pct) => {
        const c2 = round(mul(costPerBox, add(ONE, div(dec(String(pct)), HUNDRED))), 0);
        return { cost_change_percent: pct, cost_per_box: str(c2), margin_percent: str(div(mul(sub(priceEx, c2), HUNDRED), priceEx), 2) };
      });
      pricing = {
        basis: 'Biên lãi tính trên giá bán chưa VAT: (giá chưa VAT − giá vốn) / giá chưa VAT',
        vat_percent: vat === null ? null : str(vat),
        vat_note: vat === null ? 'Chưa có thuế suất VAT — giá dưới đây là giá chưa VAT' : 'Thuế suất VAT do người dùng nhập; skill không xác định thuế suất áp dụng — kiểm tra với kế toán thuế',
        price_before_vat_at_target: suggested === null ? null : str(round(suggested, 0)),
        price_incl_vat: str(priceIncl), price_rounding: `làm tròn lên bội số ${str(step)} đồng`,
        price_before_vat: str(priceEx), margin_percent: str(margin, 2),
        gross_profit_per_box: str(sub(priceEx, costPerBox)),
        sensitivity: sens,
      };
    }
  } else if (costPerBox === null && (p.target_margin_percent !== undefined || p.price_incl_vat !== undefined)) {
    method.push('Không đề xuất giá vì giá vốn bộ chưa đầy đủ');
  }

  return {
    code: box.code, name: box.name,
    model: box.model === 'virtual-combo' ? 'virtual-combo' : 'physical-kit',
    model_note: box.model === 'virtual-combo'
      ? 'Combo ảo: không tạo mã thành phẩm; tồn được trừ trên từng thành phần khi bán'
      : 'Giỏ quà đóng sẵn (thành phẩm vật lý): cần chứng từ lắp ráp — xuất thành phần, nhập giỏ thành phẩm; cần mã hàng cho giỏ',
    components: lines.map(({ _eff, _avail, _cost, _factor, _stockUnit, ...rest }) => rest),
    extra_costs: extraLines,
    material_cost: costComplete ? str(round(material, 0)) : null,
    cost_per_box: costPerBox === null ? null : str(costPerBox),
    cost_complete: costComplete,
    max_buildable: maxBoxes === null ? '0' : maxBoxes.toString(),
    bottleneck,
    target_quantity: target === null ? null : target.toString(),
    target_feasible: target === null ? null : shortages.length === 0,
    shortages,
    pricing,
    method,
    issues,
  };
}

/** Check a production plan {boxCode: qty} against shared stock. */
export function checkPlan(boxes, stock, plan) {
  const need = new Map();
  for (const b of boxes) {
    const n = plan?.[b.code];
    if (!n) continue;
    for (const c of b.components ?? []) {
      const factor = c.per_stock_unit ? dec(String(c.per_stock_unit)) : ONE;
      const eff = mul(dec(String(c.qty)), add(ONE, div(c.waste_percent ? dec(String(c.waste_percent)) : ZERO, HUNDRED)));
      const inStockUnits = div(mul(eff, dec(String(n))), factor);
      need.set(c.sku, add(need.get(c.sku) ?? ZERO, inStockUnits));
    }
  }
  const rows = [...need].map(([sku, n]) => {
    const s = stock.get(sku);
    const have = s?.on_hand ?? ZERO;
    return { sku, need_in_stock_unit: str(n, 3), on_hand: str(have), stock_unit: s?.unit ?? null, enough: cmp(have, n) >= 0 };
  });
  return { plan, feasible: rows.every((r) => r.enough), rows };
}

export function sharedComponents(boxes) {
  const used = new Map();
  for (const b of boxes) for (const c of b.components ?? []) used.set(c.sku, [...(used.get(c.sku) ?? []), b.code]);
  return [...used].filter(([, bs]) => new Set(bs).size > 1).map(([sku, bs]) => ({ sku, boxes: [...new Set(bs)], note: 'Thành phần dùng chung: số bộ tối đa của từng giỏ tính riêng; dùng plan để kiểm tra khi làm nhiều loại giỏ cùng lúc' }));
}

export function run(stockText, spec) {
  const { stock, issues } = readStock(stockText);
  const boxes = (spec.boxes ?? []).map((b) => buildBox(b, stock));
  return {
    schema: 'awesome-ke-toan/tet-gift-box-result@1',
    skill: 'tet-gift-box-builder',
    summary: boxes.map((b) => ({ code: b.code, cost_per_box: b.cost_per_box, max_buildable: b.max_buildable, bottleneck: b.bottleneck, target_feasible: b.target_feasible, price_incl_vat: b.pricing?.price_incl_vat ?? null, margin_percent: b.pricing?.margin_percent ?? null, errors: b.issues.filter((i) => i.severity === 'error').length })),
    shared_components: sharedComponents(spec.boxes ?? []),
    plan_check: spec.plan ? checkPlan(spec.boxes ?? [], stock, spec.plan) : null,
    boxes,
    issues,
    approval_status: 'not-required: kế hoạch đọc-only; lệnh lắp ráp, nhập kho, giá bán cần người duyệt',
  };
}
