export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function isValidPhone(phone) {
  return /^[+\d\s\-()]{7,18}$/.test(String(phone || '').trim());
}

export function getRoleType(employee, roles = []) {
  if (!employee) return 'employee';
  const roleObj = roles.find((r) => r.id === employee.roleId);
  if (roleObj && roleObj.systemType) return roleObj.systemType;
  return employee.roleType || 'employee';
}
