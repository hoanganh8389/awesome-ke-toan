// Self-contained HTML dashboard (no external scripts, fonts or images) from a buildDashboard() result.
// Chart rules: one blue series (#257de0 light / #338ced dark, validated), KPI row as tiles, store ranking as
// horizontal bars in one hue, status colours only for alerts and always with an icon + label, a table view for every chart.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** "1585000" → "1.585.000"; "-2000" → "−2.000"; null → "—" */
export function vnd(s) {
  if (s === null || s === undefined) return '—';
  const [i, f] = String(s).split('.'); const neg = i.startsWith('-'); const d = neg ? i.slice(1) : i;
  return `${neg ? '−' : ''}${d.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${f ? `,${f}` : ''}`;
}
export const pctVi = (s) => (s === null || s === undefined ? '—' : `${vnd(s)}%`);
const dmy = (iso) => iso.split('-').reverse().join('/');
const LEVEL = { critical: ['Nghiêm trọng', '⛔'], serious: ['Cần xử lý', '▲'], warning: ['Cảnh báo', '!'] };

function columnChart(days) {
  const W = 640; const H = 240; const L = 72; const R = 12; const T = 16; const B = 36;
  const vals = days.map((d) => Number(d.total));
  const max = Math.max(0, ...vals); const min = Math.min(0, ...vals);
  const span = max - min || 1; const y = (v) => T + ((max - v) / span) * (H - T - B);
  const step = (W - L - R) / days.length; const bw = Math.max(4, Math.min(48, step - 2));
  const ticks = [max, (max + min) / 2, min].filter((v, i, a) => a.indexOf(v) === i);
  const grid = ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="grid"/><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" class="ax" text-anchor="end">${esc(vnd(String(Math.round(v))))}</text>`).join('');
  const bars = days.map((d, i) => {
    const v = vals[i]; const x = L + i * step + (step - bw) / 2; const y0 = y(0); const y1 = y(v); const h = Math.abs(y0 - y1);
    const top = Math.min(y0, y1); const r = Math.min(4, h, bw / 2);
    // rounded only at the data end, square at the baseline
    const p = v >= 0
      ? `M${x},${y0} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${y0} Z`
      : `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + bw - r} Q${x + bw},${y1} ${x + bw},${y1 - r} V${y0} Z`;
    const label = days.length <= 16 || i % Math.ceil(days.length / 16) === 0 ? `<text x="${(x + bw / 2).toFixed(1)}" y="${H - B + 16}" class="ax" text-anchor="middle">${esc(dmy(d.date).slice(0, 5))}</text>` : '';
    return `<g class="hit" tabindex="0" data-tip="${esc(`${dmy(d.date)}: ${vnd(d.total)} đ`)}"><rect x="${(L + i * step).toFixed(1)}" y="${T}" width="${step.toFixed(1)}" height="${H - T - B}" fill="transparent"/>${h > 0 ? `<path d="${p}" class="bar"/>` : ''}</g>${label}`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Doanh thu thuần theo ngày">${grid}<line x1="${L}" x2="${W - R}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" class="base"/>${bars}</svg>`;
}

function storeBars(stores) {
  const rows = [...stores].sort((a, b) => Number(b.DT_THUAN) - Number(a.DT_THUAN));
  const max = Math.max(1, ...rows.map((r) => Math.abs(Number(r.DT_THUAN))));
  return `<div class="hbars">${rows.map((r) => {
    const w = Math.max(0, (Number(r.DT_THUAN) / max) * 100);
    return `<div class="hrow hit" tabindex="0" data-tip="${esc(`${r.store}: ${vnd(r.DT_THUAN)} đ · ${r.SO_DON} đơn`)}"><span class="hlab">${esc(r.store)}</span><span class="htrack"><span class="hbar" style="width:${w.toFixed(2)}%"></span></span><span class="hval">${esc(vnd(r.DT_THUAN))}</span></div>`;
  }).join('')}</div>`;
}

const tile = (label, value, sub = '', status = null) => `<div class="tile"><div class="tl">${esc(label)}</div><div class="tv">${esc(value)}</div>${status ? `<div class="st ${status[0]}"><span class="ic" aria-hidden="true">${status[2]}</span>${esc(status[1])}</div>` : ''}${sub ? `<div class="ts">${esc(sub)}</div>` : ''}</div>`;

export function renderHtml(r) {
  const c = r.chain;
  const gapStatus = c.LECH_TIEN === null ? null : Number(c.LECH_TIEN) < 0 ? ['critical', 'Thiếu tiền', '⛔'] : Number(c.LECH_TIEN) > 0 ? ['warning', 'Thừa tiền', '!'] : ['good', 'Khớp', '✓'];
  const retStatus = c.TY_LE_TRA !== null && Number(c.TY_LE_TRA) > Number(r.thresholds.return_pct) ? ['warning', `Trên ngưỡng ${r.thresholds.return_pct}%`, '!'] : null;
  const tiles = [
    tile('Doanh thu thuần', `${vnd(c.DT_THUAN)} đ`, `Bán ${vnd(c.DT_GOP)} − trả ${vnd(c.TRA_HANG)}`),
    tile('Số đơn', vnd(String(c.SO_DON)), `TB ${vnd(c.GTTB_DON)} đ/đơn · ${c.DON_HUY} đơn hủy`),
    tile('Lãi gộp', c.LAI_GOP === null ? 'Chưa có giá vốn' : `${vnd(c.LAI_GOP)} đ`, c.BIEN_LAI_GOP === null ? '' : `Biên ${pctVi(c.BIEN_LAI_GOP)}`, c.LAI_GOP_DU ? null : ['warning', 'Chưa đủ giá vốn', '!']),
    tile('Tỷ lệ trả hàng', pctVi(c.TY_LE_TRA), `${vnd(c.TRA_HANG)} đ`, retStatus),
    tile('Tiền về', c.TIEN_VE === null ? 'Chưa có file' : `${vnd(c.TIEN_VE)} đ`, `Phải thu ngay ${vnd(c.PHAI_THU_NGAY)} đ · chưa thu ${vnd(c.CHUA_THU)} đ`),
    tile('Lệch tiền', c.LECH_TIEN === null ? '—' : `${vnd(c.LECH_TIEN)} đ`, 'Tiền về − phải thu ngay', gapStatus),
  ].join('');
  const alerts = r.alerts.length
    ? `<ul class="alerts">${r.alerts.map((a) => `<li class="al ${a.level}"><span class="ic" aria-hidden="true">${LEVEL[a.level][1]}</span><b>${LEVEL[a.level][0]}</b><span class="m">${esc(a.message)}</span><span class="k">${esc(a.kpi)}</span></li>`).join('')}</ul>`
    : '<p class="ok"><span class="ic" aria-hidden="true">✓</span><b>Không có cảnh báo</b></p>';
  const th = (cols, txt = 1) => `<tr>${cols.map((x, i) => `<th${i >= txt ? ' class="n"' : ''}>${esc(x)}</th>`).join('')}</tr>`;
  const td = (cells, txt = 1, cls = '') => `<tr${cls}>${cells.map((x, i) => `<td${i >= txt ? ' class="n"' : ''}>${esc(x)}</td>`).join('')}</tr>`;
  const storeTable = `<table><thead>${th(['Cửa hàng', 'Doanh thu thuần', 'Số đơn', 'TB/đơn', 'Lãi gộp', 'Biên', 'Trả hàng', 'Đơn hủy', 'Tiền về', 'Lệch tiền'])}</thead><tbody>${[...r.by_store, c].map((s) => td([s.store, vnd(s.DT_THUAN), String(s.SO_DON), vnd(s.GTTB_DON), s.LAI_GOP === null ? '—' : `${vnd(s.LAI_GOP)}${s.LAI_GOP_DU ? '' : ' (chưa đủ)'}`, pctVi(s.BIEN_LAI_GOP), pctVi(s.TY_LE_TRA), String(s.DON_HUY), vnd(s.TIEN_VE), vnd(s.LECH_TIEN)], 1, s === c ? ' class="tot"' : '')).join('')}</tbody></table>`;
  const dayTable = `<table><thead>${th(['Ngày', ...r.stores, 'Cả chuỗi'])}</thead><tbody>${r.by_day.map((d) => td([dmy(d.date), ...r.stores.map((s) => vnd(d[s])), vnd(d.total)])).join('')}</tbody></table>`;
  const skuTable = `<table><thead>${th(['Mã hàng', 'Tên hàng', 'SL thuần', 'Doanh thu thuần', 'Lãi gộp', 'Biên'], 2)}</thead><tbody>${r.by_sku.slice(0, 10).map((x) => td([x.sku, x.name, vnd(x.qty), vnd(x.net), x.profit === null ? '—' : `${vnd(x.profit)}${x.complete ? '' : ' (chưa đủ)'}`, pctVi(x.margin)], 2)).join('')}</tbody></table>`;
  const dict = `<table class="dict"><thead><tr><th>Mã</th><th>Chỉ số</th><th>Công thức</th><th>Xử lý</th></tr></thead><tbody>${r.kpi_definitions.map((k) => `<tr><td><code>${esc(k.id)}</code></td><td>${esc(k.name)} (${esc(k.unit)})</td><td>${esc(k.formula)}</td><td>${esc(k.handling)}</td></tr>`).join('')}</tbody></table>`;
  return `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(r.title)} ${esc(dmy(r.period.from))} – ${esc(dmy(r.period.to))}</title>
<style>
:root{--page:#f9f9f9;--surface:#ffffff;--ink:#191919;--ink2:#666666;--grid:#e7e7e7;--line:#d4d4d4;--s1:#257de0;--good:#0aac23;--warning:#fbb315;--serious:#f18a59;--critical:#dc3c3d;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--page:#0b0b0b;--surface:#191919;--ink:#efefef;--ink2:#9c9c9c;--grid:#303030;--line:#3a3a3a;--s1:#338ced}}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px 48px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:0 0 12px}
.meta{color:var(--ink2);margin:0 0 20px}.card{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:16px;margin:0 0 16px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:0 0 16px}
.tile{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:12px 14px}.tl{color:var(--ink2);font-size:12px}.tv{font-size:20px;font-weight:600;margin:2px 0;font-variant-numeric:tabular-nums}.ts{color:var(--ink2);font-size:12px}
.st{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:600}.ic{display:inline-block;width:16px;height:16px;border-radius:50%;text-align:center;line-height:16px;font-size:10px;color:#fff;flex:none}
.good .ic{background:var(--good)}.warning .ic{background:var(--warning);color:#191919}.serious .ic{background:var(--serious);color:#191919}.critical .ic{background:var(--critical)}
.tiles>*,.grid2>*{min-width:0}.grid2{display:grid;grid-template-columns:3fr 2fr;gap:16px;align-items:start}@media (max-width:820px){.grid2{grid-template-columns:1fr}}
svg{width:100%;height:auto;display:block}.grid{stroke:var(--grid);stroke-width:1}.base{stroke:var(--ink2);stroke-width:1}.ax{fill:var(--ink2);font-size:11px}.bar{fill:var(--s1)}
.hit{cursor:default;outline:none}.hit:focus-visible{outline:2px solid var(--s1);outline-offset:2px}.hit:hover .bar,.hit:focus .bar{opacity:.85}
.hbars{display:flex;flex-direction:column;gap:2px}.hrow{display:grid;grid-template-columns:110px 1fr auto;align-items:center;gap:8px;padding:4px 0}.hlab{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.htrack{height:14px}.hbar{display:block;height:14px;background:var(--s1);border-radius:0 4px 4px 0}.hval{font-variant-numeric:tabular-nums;color:var(--ink)}
.alerts{list-style:none;margin:0;padding:0}.al{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:baseline;padding:6px 0;border-bottom:1px solid var(--grid)}.al b{white-space:nowrap}.al .m{flex:1 1 240px;min-width:0}.al:last-child{border:0}.al .ic{transform:translateY(3px)}.k{color:var(--ink2);font-size:11px;margin-left:auto}.ok{margin:0;display:flex;gap:8px}.ok .ic{background:var(--good)}
table{border-collapse:collapse;width:100%;font-size:13px}th,td{padding:6px 8px;border-bottom:1px solid var(--grid);text-align:left;vertical-align:top}th{color:var(--ink2);font-weight:600}.n{text-align:right;font-variant-numeric:tabular-nums}
tbody tr:last-child td{border-bottom:0}.tot td{font-weight:600}.scroll{overflow-x:auto}.dict td:nth-child(3),.dict td:nth-child(4){color:var(--ink2)}code{font-size:12px}
details{margin-top:12px}summary{cursor:pointer;color:var(--ink2)}#tip{position:fixed;pointer-events:none;background:var(--ink);color:var(--surface);padding:6px 8px;border-radius:6px;font-size:12px;display:none;z-index:9;white-space:nowrap}
footer{color:var(--ink2);font-size:12px}footer ul{padding-left:18px}
@media print{#tip{display:none!important}.card,.tile{break-inside:avoid}}
</style></head><body><main>
<h1>${esc(r.title)}</h1>
<p class="meta">${esc(dmy(r.period.from))} – ${esc(dmy(r.period.to))} · ${r.period.days} ngày có bán · ${r.stores.length} cửa hàng · báo cáo quản trị từ file POS, không phải báo cáo tài chính</p>
<section class="tiles" aria-label="Chỉ số chính">${tiles}</section>
<section class="card"><h2>Cảnh báo</h2>${alerts}</section>
<div class="grid2">
<section class="card"><h2>Doanh thu thuần theo ngày (đ)</h2>${columnChart(r.by_day)}<details><summary>Xem dạng bảng</summary><div class="scroll">${dayTable}</div></details></section>
<section class="card"><h2>Doanh thu thuần theo cửa hàng (đ)</h2>${storeBars(r.by_store)}</section>
</div>
<section class="card"><h2>Theo cửa hàng</h2><div class="scroll">${storeTable}</div></section>
<section class="card"><h2>Mặt hàng doanh thu cao nhất</h2><div class="scroll">${skuTable}</div></section>
<section class="card"><h2>Định nghĩa chỉ số</h2><div class="scroll">${dict}</div></section>
<footer><p>Giả định:</p><ul>${r.assumptions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul><p>${r.issues.length ? `${r.issues.length} ghi chú dữ liệu — xem sheet "Loi" trong file Excel.` : 'Không có lỗi dữ liệu.'} Tạo bởi skill management-dashboard-builder (awesome-ke-toan).</p></footer>
</main><div id="tip" role="status"></div>
<script>(()=>{const t=document.getElementById('tip');const show=(e,el)=>{t.textContent=el.dataset.tip;t.style.display='block';const r=el.getBoundingClientRect();const x=e&&e.clientX!=null?e.clientX:r.left+r.width/2;const y=e&&e.clientY!=null?e.clientY:r.top;t.style.left=Math.min(x+12,innerWidth-t.offsetWidth-8)+'px';t.style.top=Math.max(8,y-36)+'px'};const hide=()=>{t.style.display='none'};document.querySelectorAll('[data-tip]').forEach(el=>{el.addEventListener('mousemove',e=>show(e,el));el.addEventListener('mouseleave',hide);el.addEventListener('focus',()=>show(null,el));el.addEventListener('blur',hide)})})();</script>
</body></html>
`;
}
