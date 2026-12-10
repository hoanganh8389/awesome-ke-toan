#!/usr/bin/env node
// Usage: node read-invoice.mjs <file|folder>... [--out <folder>] [--tolerance 1]
// Reads .xml e-invoices and .json AI extractions; writes invoices.csv, lines.csv, issues.csv, result.json.
// Read-only on inputs. Exit 0 when the run completed (even with invoice issues), 2 on usage error.
import { readFileSync, writeFileSync, statSync, readdirSync, mkdirSync } from 'node:fs';
import { join, extname, basename, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { readInvoiceXml, readExtractedJson, findDuplicates, summarize, SCHEMA } from './invoice.mjs';
import { toCsv } from './_lib/csv.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const MAX_BYTES = 5 * 1024 * 1024;

export function collect(paths) {
  const files = [];
  for (const p of paths) {
    const st = statSync(p);
    if (st.isDirectory()) {
      for (const f of readdirSync(p).sort()) if (['.xml', '.json'].includes(extname(f).toLowerCase())) files.push(join(p, f));
    } else files.push(p);
  }
  return files;
}

export function run(files, { toleranceVnd = '1' } = {}) {
  const invoices = [];
  for (const f of files) {
    const buf = readFileSync(f);
    const source = { file: basename(f), sha256: createHash('sha256').update(buf).digest('hex') };
    if (buf.length > MAX_BYTES) {
      invoices.push({ schema: SCHEMA, source, key: null, lines: [], method: [], issues: [{ code: 'FILE_TOO_LARGE', severity: 'error', message: `File lớn hơn ${MAX_BYTES} byte` }] });
      continue;
    }
    const text = buf.toString('utf8');
    if (extname(f).toLowerCase() === '.json') {
      let obj;
      try { obj = JSON.parse(text); } catch (e) {
        invoices.push({ schema: SCHEMA, source, key: null, lines: [], method: [], issues: [{ code: 'JSON_UNREADABLE', severity: 'error', message: e.message }] });
        continue;
      }
      for (const o of Array.isArray(obj) ? obj : [obj]) invoices.push(readExtractedJson(o, source, { toleranceVnd }));
    } else {
      invoices.push(...readInvoiceXml(text, { ...source, format: 'xml' }, { toleranceVnd }));
    }
  }
  const duplicates = findDuplicates(invoices);
  return {
    schema: 'awesome-ke-toan/invoice-reader-result@1',
    skill: 'invoice-reader',
    summary: summarize(invoices, duplicates),
    approval_status: 'not-required: read-only, nothing posted',
    invoices,
    duplicates,
  };
}

export function tables(result) {
  const inv = result.invoices;
  const invoiceRows = inv.map((i) => ({
    file: i.source?.file, key: i.key, form_no: i.invoice?.form_no, series: i.invoice?.series, number: i.invoice?.number,
    issue_date: i.invoice?.issue_date, seller_tax_code: i.seller?.tax_code, seller_name: i.seller?.name,
    buyer_tax_code: i.buyer?.tax_code, buyer_name: i.buyer?.name, currency: i.invoice?.currency,
    total_before_tax: i.totals?.total_before_tax, total_vat: i.totals?.total_vat, total_payable: i.totals?.total_payable,
    authority_code: i.invoice?.tax_authority_code,
    errors: i.issues.filter((x) => x.severity === 'error').length, warnings: i.issues.filter((x) => x.severity === 'warning').length,
  }));
  const lineRows = inv.flatMap((i) => i.lines.map((l) => ({ file: i.source?.file, key: i.key, ...l })));
  const issues = [
    ...inv.flatMap((i) => i.issues.map((x) => ({ file: i.source?.file, key: i.key, ...x }))),
    ...result.duplicates.map((d) => ({ file: d.files.join(' | '), key: d.key, code: d.code, severity: d.severity, field: '', message: d.message })),
  ];
  return { invoiceRows, lineRows, issues };
}

const ISSUE_COLS = ['file', 'key', 'severity', 'code', 'field', 'message'];
const MONEY = ['total_before_tax', 'total_vat', 'total_payable', 'quantity', 'unit_price', 'discount_rate', 'discount_amount', 'amount', 'errors', 'warnings'];

export function workbook(result) {
  const t = tables(result);
  const cols = (rows) => Object.keys(rows[0] ?? {});
  return xlsx([
    { name: 'Hoa don', columns: cols(t.invoiceRows), rows: t.invoiceRows, numeric: MONEY },
    { name: 'Dong hang', columns: cols(t.lineRows), rows: t.lineRows, numeric: MONEY },
    { name: 'Loi', columns: ISSUE_COLS, rows: t.issues },
  ]);
}

export function writeOutputs(result, outDir) {
  mkdirSync(outDir, { recursive: true });
  const t = tables(result);
  writeFileSync(join(outDir, 'invoices.csv'), toCsv(t.invoiceRows));
  writeFileSync(join(outDir, 'lines.csv'), toCsv(t.lineRows));
  writeFileSync(join(outDir, 'issues.csv'), toCsv(t.issues, ISSUE_COLS));
  writeFileSync(join(outDir, 'ket-qua.xlsx'), workbook(result));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(result, null, 2));
}

function main(argv) {
  const args = [...argv];
  let out = 'ket-qua-hoa-don';
  let tol = '1';
  const paths = [];
  while (args.length) {
    const a = args.shift();
    if (a === '--out') out = args.shift();
    else if (a === '--tolerance') tol = args.shift();
    else if (a === '-h' || a === '--help') { console.log('node read-invoice.mjs <file|folder>... [--out folder] [--tolerance 1]'); return 0; }
    else paths.push(a);
  }
  if (!paths.length) { console.error('Cần ít nhất một file .xml/.json hoặc thư mục'); return 2; }
  const files = collect(paths);
  const result = run(files, { toleranceVnd: tol });
  writeOutputs(result, out);
  const s = result.summary;
  console.log(`Đã đọc ${s.invoices} hóa đơn từ ${s.files} file: ${s.invoices_without_errors} không lỗi, ${s.invoices_with_errors} có lỗi, ${s.duplicates_exact} trùng, ${s.duplicates_suspected} nghi trùng.`);
  console.log(`Kết quả: ${resolve(out)} (ket-qua.xlsx, invoices.csv, lines.csv, issues.csv, result.json)`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/').replace(/^([A-Za-z]):/, '/$1:')}` || process.argv[1]?.endsWith('read-invoice.mjs')) {
  process.exitCode = main(process.argv.slice(2));
}
