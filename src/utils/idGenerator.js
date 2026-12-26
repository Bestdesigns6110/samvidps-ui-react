export function generateNextId(list, prefix, padLength = 3) {
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  list.forEach((item) => {
    const id = item.id || item.employeeId || '';
    const match = String(id).match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  return `${prefix}${String(maxNum + 1).padStart(padLength, '0')}`;
}

/**
 * Generates the next Project ID in `PRJ<YY><NNN>` format (e.g., `PRJ27001`),
 * where `YY` is the 2-digit year and `NNN` is the zero-padded serial count for that year.
 */
export function generateNextProjectId(list = [], dateOrYear, padLength = 3) {
  let yearFull;
  if (typeof dateOrYear === 'number' && Number.isFinite(dateOrYear)) {
    yearFull = dateOrYear;
  } else if (typeof dateOrYear === 'string' && /^\d{4}/.test(dateOrYear.trim())) {
    yearFull = Number(dateOrYear.trim().slice(0, 4));
  } else {
    yearFull = new Date().getFullYear();
  }

  const yy = String(yearFull).slice(-2);
  const regex = new RegExp(`^PRJ${yy}(\\d+)$`, 'i');
  let maxSeq = 0;

  list.forEach((item) => {
    const id = String(item?.id ?? item?.project_id ?? item?.projectId ?? '').trim();
    const match = id.match(regex);
    if (match) {
      const seq = Number.parseInt(match[1], 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  });

  return `PRJ${yy}${String(maxSeq + 1).padStart(padLength, '0')}`;
}
