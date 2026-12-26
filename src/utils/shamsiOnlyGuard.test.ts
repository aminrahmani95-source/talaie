import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walkTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...walkTsxFiles(full));
    } else if (name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

describe('Shamsi-only UI guard', () => {
  it('forbids Gregorian <input type="date"> across all UI components', () => {
    const componentsRoot = join(process.cwd(), 'src', 'components');
    const files = walkTsxFiles(componentsRoot);
    const offenders: string[] = [];

    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      if (/type\s*=\s*["']date["']/.test(content)) {
        offenders.push(file.replace(process.cwd() + '/', ''));
      }
    }

    expect(
      offenders,
      `تاریخ میلادی (type="date") در این فایل‌ها پیدا شد؛ در تمام رابط کاربری باید از انتخابگر تاریخ شمسی استفاده شود: ${offenders.join(', ')}`
    ).toEqual([]);
  });
});
