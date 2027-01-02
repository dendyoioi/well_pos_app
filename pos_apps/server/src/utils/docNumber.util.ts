type DocModelKey = 'purchaseRequest' | 'purchaseOrder' | 'supplierInvoice' | 'stockTransfer';

/**
 * Menghasilkan nomor dokumen berurutan per bulan per tenant:
 *   PR/YYYYMM/0001
 *   PO/YYYYMM/0001
 *   AP/YYYYMM/0001
 *   TRF/YYYYMM/0001
 * Aman dipanggil dengan instance Prisma maupun transaction client (`tx`).
 */
export async function generateMonthlyDocNumber(
  db: any,
  tenantId: string,
  prefix: 'PR' | 'PO' | 'AP' | 'TRF',
  model: DocModelKey,
  field: 'prNumber' | 'poNumber' | 'invoiceNumber' | 'transferNumber',
  date: Date = new Date()
): Promise<string> {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const monthPrefix = `${prefix}/${yyyy}${mm}/`;

  const existing = await db[model].findMany({
    where: {
      tenantId,
      [field]: { startsWith: monthPrefix },
    },
    select: { [field]: true },
    orderBy: { [field]: 'desc' },
    take: 25,
  });

  let maxSeq = 0;
  for (const row of existing) {
    const val = String(row[field] || '');
    const suffix = val.slice(monthPrefix.length);
    const num = parseInt(suffix, 10);
    if (!Number.isNaN(num) && num > maxSeq) {
      maxSeq = num;
    }
  }

  let candidateSeq = maxSeq + 1;
  while (true) {
    const candidate = `${monthPrefix}${String(candidateSeq).padStart(4, '0')}`;
    const conflict = await db[model].findFirst({
      where: { tenantId, [field]: candidate },
      select: { id: true },
    });
    if (!conflict) {
      return candidate;
    }
    candidateSeq++;
  }
}
