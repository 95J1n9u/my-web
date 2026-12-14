// 관리자 승인 기반 로그인 허용 기간 관리
//
// users/{uid} 문서 필드:
//   accessStatus     'pending' | 'approved' | 'revoked'  (없으면 pending 취급)
//   accessStartAt    Timestamp  사용 시작 시각
//   accessEndAt      Timestamp  사용 종료 시각
//   accessApprovedBy 승인한 관리자 uid
//   accessUpdatedAt  마지막 변경 시각
//
// 관리자(role === 'admin')는 기간과 상관없이 항상 허용된다.
// 같은 조건이 firestore.rules 의 hasActiveAccess() 에도 들어 있다.

export const ACCESS_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REVOKED: 'revoked',
};

export const ACCESS_REASON = {
  ADMIN: 'admin',
  ACTIVE: 'active',
  PENDING: 'pending',
  REVOKED: 'revoked',
  NOT_STARTED: 'not_started',
  EXPIRED: 'expired',
};

export const toDate = value => {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value.seconds === 'number') return new Date(value.seconds * 1000);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const evaluateAccess = (userData, now = new Date()) => {
  if (userData?.role === 'admin') {
    return { allowed: true, reason: ACCESS_REASON.ADMIN };
  }

  const status = userData?.accessStatus || ACCESS_STATUS.PENDING;
  const startAt = toDate(userData?.accessStartAt);
  const endAt = toDate(userData?.accessEndAt);
  const base = { startAt, endAt, status };

  if (status === ACCESS_STATUS.REVOKED) {
    return { ...base, allowed: false, reason: ACCESS_REASON.REVOKED };
  }
  if (status !== ACCESS_STATUS.APPROVED || !startAt || !endAt) {
    return { ...base, allowed: false, reason: ACCESS_REASON.PENDING };
  }
  if (now < startAt) {
    return { ...base, allowed: false, reason: ACCESS_REASON.NOT_STARTED };
  }
  if (now > endAt) {
    return { ...base, allowed: false, reason: ACCESS_REASON.EXPIRED };
  }
  return { ...base, allowed: true, reason: ACCESS_REASON.ACTIVE };
};

export const formatDate = value => {
  const date = toDate(value);
  return date ? date.toLocaleDateString('ko-KR') : '-';
};

export const formatPeriod = (startAt, endAt) =>
  `${formatDate(startAt)} ~ ${formatDate(endAt)}`;

export const getAccessMessage = result => {
  switch (result?.reason) {
    case ACCESS_REASON.REVOKED:
      return '관리자가 사용 승인을 해제했습니다. 관리자에게 문의해주세요.';
    case ACCESS_REASON.NOT_STARTED:
      return `사용 기간이 아직 시작되지 않았습니다. (사용 가능 기간: ${formatPeriod(result.startAt, result.endAt)})`;
    case ACCESS_REASON.EXPIRED:
      return `사용 기간이 끝났습니다. (사용 가능 기간: ${formatPeriod(result.startAt, result.endAt)}) 연장이 필요하면 관리자에게 문의해주세요.`;
    case ACCESS_REASON.PENDING:
      return '관리자 승인을 기다리고 있습니다. 승인되면 정해진 기간 동안 로그인할 수 있습니다.';
    default:
      return '';
  }
};

export const getAccessBadge = userData => {
  const result = evaluateAccess(userData);
  switch (result.reason) {
    case ACCESS_REASON.ADMIN:
      return { label: '제한 없음', className: 'bg-purple-100 text-purple-800' };
    case ACCESS_REASON.ACTIVE:
      return { label: '사용 중', className: 'bg-green-100 text-green-800' };
    case ACCESS_REASON.NOT_STARTED:
      return { label: '시작 전', className: 'bg-blue-100 text-blue-800' };
    case ACCESS_REASON.EXPIRED:
      return { label: '기간 만료', className: 'bg-gray-200 text-gray-700' };
    case ACCESS_REASON.REVOKED:
      return { label: '승인 해제', className: 'bg-red-100 text-red-800' };
    default:
      return { label: '승인 대기', className: 'bg-yellow-100 text-yellow-800' };
  }
};

// <input type="date"> 값 <-> Date 변환 (종료일은 그날 23:59:59 까지 허용)
export const dateInputToStart = value =>
  value ? new Date(`${value}T00:00:00`) : null;
export const dateInputToEnd = value =>
  value ? new Date(`${value}T23:59:59`) : null;
export const toDateInputValue = value => {
  const date = toDate(value);
  if (!date) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
