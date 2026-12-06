import { describe, expect, it } from 'vitest';
import { buildClientLetterDraft, referralSummary, splitActions, suggestClientActions } from './clientLetter';

describe('client referral letter draft', () => {
  const src = {
    key: 'tk-1795800000-ab12',
    kind: 'TICKET' as const,
    projectCode: 'PRJ-1052',
    projectTitle: 'آپارتمان زعفرانیه',
    customerName: 'خانم احمدی',
    address: 'تهران، زعفرانیه، کوچه‌ی یاس',
    categoryLabel: '6. عدم آمادگی بستر ساختمان، کناف یا برق',
    categoryCode: 'SITE_NOT_READY',
    description: 'کناف سقف پذیرایی اجرا نشده و برق موتور شید نیامده است.',
    reportedDate: '1405/09/15',
    photos: ['projects/p/1.jpg'],
  };

  it('fills a formal draft from the ticket', () => {
    const d = buildClientLetterDraft(src, { today: '1405/09/16', signerName: 'امین رحمانی' });
    expect(d.recipient).toContain('خانم احمدی');
    expect(d.subject).toContain('PRJ-1052');
    expect(d.intro).toContain('۱۴۰۵/۰۹/۱۵');
    expect(d.intro).toContain('زعفرانیه');
    expect(d.issue).toMatch(/^عدم آمادگی بستر ساختمان/); // the "6." numbering is dropped
    expect(d.letterNo).toContain('۱۰۵۲');
    expect(d.includePhotos).toBe(true);
    expect(d.signerName).toBe('امین رحمانی');
  });

  it('suggests what the client must do, by category and by the description', () => {
    const a = suggestClientActions('SITE_NOT_READY', 'کناف اجرا نشده و برق موتور نیست');
    expect(a.some((x) => x.includes('زیرسازی'))).toBe(true);
    expect(a.some((x) => x.includes('برق'))).toBe(true);
    expect(suggestClientActions('CUSTOMER_ABSENT', '')[0]).toContain('حضور');
    expect(suggestClientActions(undefined, 'چیز دیگری')).toHaveLength(2);
  });

  it('turns the editable actions box into a clean numbered list', () => {
    expect(splitActions('1. اول\n\n- دوم\n۳) سوم\n  چهارم ')).toEqual(['اول', 'دوم', 'سوم', 'چهارم']);
  });

  it('works without a customer name or address', () => {
    const d = buildClientLetterDraft({ key: 'x', kind: 'STUCK' }, { today: '1405/09/16' });
    expect(d.recipient).toBe('کارفرمای محترم');
    expect(d.includePhotos).toBe(false);
  });

  it('summarises the referral for the ticket record', () => {
    const s = referralSummary({ letterNo: 'GT/۱۴۰۵/۱۰۵۲', date: '۱۴۰۵/۰۹/۱۶', actions: '1. کناف\n2. برق', deadline: 'تا ۲۰ آذر' });
    expect(s).toContain('GT/۱۴۰۵/۱۰۵۲');
    expect(s).toContain('کناف؛ برق');
    expect(s).toContain('مهلت: تا ۲۰ آذر');
    expect(referralSummary({ letterNo: 'x', date: 'y', actions: '', deadline: '' })).not.toContain('مهلت');
  });
});
