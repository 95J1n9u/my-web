import { evaluateAccess, ACCESS_REASON, dateInputToEnd } from './access';

const day = (s) => new Date(`${s}T12:00:00`);
const approved = {
  accessStatus: 'approved',
  accessStartAt: new Date('2026-12-01T00:00:00'),
  accessEndAt: dateInputToEnd('2026-12-31'),
};

test('관리자는 기간과 상관없이 허용', () => {
  expect(evaluateAccess({ role: 'admin' }).reason).toBe(ACCESS_REASON.ADMIN);
});

test('승인 정보가 없으면 승인 대기', () => {
  expect(evaluateAccess({ role: 'user' })).toMatchObject({ allowed: false, reason: ACCESS_REASON.PENDING });
  expect(evaluateAccess(undefined).allowed).toBe(false);
});

test('기간 안이면 허용, 전/후면 차단', () => {
  expect(evaluateAccess(approved, day('2026-12-15')).allowed).toBe(true);
  expect(evaluateAccess(approved, day('2026-11-30')).reason).toBe(ACCESS_REASON.NOT_STARTED);
  expect(evaluateAccess(approved, new Date('2026-12-31T23:59:00')).allowed).toBe(true);
  expect(evaluateAccess(approved, day('2027-01-01')).reason).toBe(ACCESS_REASON.EXPIRED);
});

test('승인 해제되면 기간 안이어도 차단', () => {
  expect(evaluateAccess({ ...approved, accessStatus: 'revoked' }, day('2026-12-15')).reason).toBe(ACCESS_REASON.REVOKED);
});

test('Firestore Timestamp 형태도 처리', () => {
  const ts = (d) => ({ toDate: () => d });
  const u = { accessStatus: 'approved', accessStartAt: ts(approved.accessStartAt), accessEndAt: ts(approved.accessEndAt) };
  expect(evaluateAccess(u, day('2026-12-15')).allowed).toBe(true);
});
