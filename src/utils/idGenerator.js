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
