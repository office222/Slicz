/**
 * Merchant importer verification (Independent Checkpoint #2).
 * Fictional test businesses only. Run with: bun scripts/merchant-import-tests.ts
 */
import {
  applyMapping,
  forbiddenColumns,
  parseCsv,
  processingFeeCents,
  processRows,
  suggestMapping,
} from '../src/lib/merchantImport';

const CSV = `business_name,category,street_address,city,state,zip,phone,website,hours,source_name,source_record_id,logo_url
Testville Pasta House,Italian Restaurant,12 main street,testville,Texas,73301,(512) 555-0111,www.testvillepasta.example,Mon-Fri 11-9,Fictional Directory,FD-001,
testville pasta house llc,italian,12 Main St,Testville,TX,73301,512-555-0111,http://testvillepasta.example/menu,Mon-Fri 11-9,Fictional Directory,FD-002,
Nowhere Cafe,,,Testville,TX,73301,(512) 555-0222,,,Fictional Directory,FD-003,
Copy Phone Plumbing,Plumber,88 Elm Ave,Testville,TX,73301,(512) 555-0111,copyphone.example,24/7,Fictional Directory,FD-004,
Same Address Salon,Salon,12 Main Street,Testville,TX,73301,(512) 555-0333,samesalon.example,Tue-Sat,Fictional Directory,FD-005,
Domain Twin Bakery,Bakery,900 Oak Rd,Testville,TX,73301,(512) 555-0444,https://copyphone.example,Daily,Fictional Directory,FD-006,
Mystery Widget Emporium,Interdimensional Widgetry,45 Pine Ct,Testville,TX,73301,(512) 555-0555,widgets.example,Mon-Sun,Fictional Directory,FD-007,
Unsafe Image Diner,American,77 Cedar Blvd,Testville,TX,73301,(512) 555-0666,https://unsafe.example/photos/storefront.jpg,Daily,Fictional Directory,FD-008,
`;

let failures = 0;
const check = (label: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
};

const rows = parseCsv(CSV);
const mapping = suggestMapping(rows[0]);
const { records, report } = processRows(applyMapping(rows, mapping));
const byLine = Object.fromEntries(records.map((r) => [r.line, r]));

check('forbidden logo column is blocked', forbiddenColumns(rows[0]).includes('logo_url'));
check('logo column is never mapped', mapping['logo_url'] === '');
check('8 records received', report.received === 8, String(report.received));

// 1 valid record
check(
  'valid record normalised',
  byLine[2].business_name === 'Testville Pasta House' &&
    byLine[2].street_address === '12 Main St' &&
    byLine[2].state === 'TX' &&
    byLine[2].phone === '+15125550111' &&
    byLine[2].category === 'italian_restaurant',
  JSON.stringify([byLine[2].street_address, byLine[2].state, byLine[2].phone]),
);

// incomplete record
check(
  'incomplete record rejected',
  byLine[4].status === 'rejected' && byLine[4].issues.some((i) => i.includes('street address')),
);

// duplicate variants
check('same business, different format flagged', byLine[3].status === 'possible_duplicate');
check(
  'duplicate telephone flagged',
  byLine[5].duplicate_reasons.some((r) => /telephone/i.test(r)),
  byLine[5].duplicate_reasons.join('; '),
);
check(
  'duplicate address flagged',
  byLine[6].duplicate_reasons.some((r) => /address/i.test(r)),
  byLine[6].duplicate_reasons.join('; '),
);
check(
  'duplicate website domain flagged',
  byLine[7].duplicate_reasons.some((r) => /domain/i.test(r)),
  byLine[7].duplicate_reasons.join('; '),
);

// unknown category
check(
  'unknown category falls back and needs review',
  byLine[8].category === 'general_local_business' && byLine[8].status === 'needs_review',
);

// unsafe image URL
check(
  'record with an image URL is rejected',
  byLine[9].status === 'rejected' && byLine[9].issues.some((i) => i.includes('image URL')),
);

// nothing public, nothing priced
check(
  'no record is public or approved by processing',
  records.every((r) => ['imported', 'needs_review', 'possible_duplicate', 'rejected'].includes(r.status)) &&
    report.approved === 0 &&
    report.published === 0,
);
check(
  'every image is a Saveers generic placeholder',
  records.every((r) => r.image_source === 'saveers_generic_placeholder' && r.image_path.startsWith('/placeholders/')),
);
check(
  'no coupon/price fields exist on a record',
  records.every((r) => !('price' in r) && !('coupon' in r) && !('deal' in r)),
);

// preserved fee formula (documentation only, charges nothing)
check(
  'processing fee formula preserved',
  [ [100, 65], [200, 69], [500, 81], [1000, 101] ].every(([c, f]) => processingFeeCents(c) === f),
);

console.log(`\n${failures === 0 ? 'ALL TESTS PASSED' : `${failures} TEST(S) FAILED`}`);
console.log(JSON.stringify(report));
process.exit(failures === 0 ? 0 : 1);
