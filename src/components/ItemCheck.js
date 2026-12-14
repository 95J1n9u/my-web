import React, { useEffect, useMemo, useState } from 'react';
import analysisService from '../services/analysisService';

// 항목별 점검: 장비/지침서/점검 항목을 고른 뒤, 그 항목에 해당하는 설정 부분만
// 붙여넣으면 해당 항목 하나만 검사해서 결과(양호/취약)와 조치 방법을 보여준다.

const FALLBACK_DEVICE_TYPES = [
  'Cisco',
  'Juniper',
  'HP',
  'Piolink',
  'Radware',
  'Passport',
  'Alteon',
  'Dasan',
  'Alcatel',
  'Extreme',
];

const FALLBACK_FRAMEWORKS = [
  { id: 'KISA', name: 'KISA 네트워크 장비 보안 가이드' },
  { id: 'CIS', name: 'CIS Controls' },
  { id: 'NW', name: 'NW 네트워크 보안 지침서' },
];

const SEVERITY_STYLE = {
  상: 'bg-red-100 text-red-800',
  중: 'bg-yellow-100 text-yellow-800',
  하: 'bg-green-100 text-green-800',
};

const STATUS_VIEW = {
  failed: {
    label: '취약',
    box: 'border-red-300 bg-red-50',
    text: 'text-red-800',
    summary: '입력한 설정에서 이 항목의 취약점이 발견되었습니다.',
  },
  passed: {
    label: '양호',
    box: 'border-green-300 bg-green-50',
    text: 'text-green-800',
    summary: '입력한 설정은 이 항목 기준을 충족합니다.',
  },
  skipped: {
    label: '점검 제외',
    box: 'border-gray-300 bg-gray-50',
    text: 'text-gray-800',
    summary: '이 항목은 입력한 장비/설정에 적용되지 않아 점검하지 않았습니다.',
  },
  unknown: {
    label: '판정 불가',
    box: 'border-gray-300 bg-gray-50',
    text: 'text-gray-800',
    summary: '분석 엔진이 이 항목에 대한 판정을 돌려주지 않았습니다. 설정을 더 넣어 다시 시도해보세요.',
  },
};

const pickExamples = (examples, deviceType) => {
  if (!examples) return [];
  if (Array.isArray(examples)) return examples;
  return examples[deviceType] || [];
};

const ItemCheck = ({ user, deviceTypes, frameworks, defaultFramework }) => {
  const deviceOptions = deviceTypes?.length ? deviceTypes : FALLBACK_DEVICE_TYPES;
  const frameworkOptions = useMemo(() => {
    const implemented = (frameworks || []).filter(
      f => f.isImplemented !== false && f.status !== 'planned'
    );
    return implemented.length ? implemented : FALLBACK_FRAMEWORKS;
  }, [frameworks]);

  const [deviceType, setDeviceType] = useState('Cisco');
  const [framework, setFramework] = useState(defaultFramework || 'KISA');
  const [rules, setRules] = useState([]);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [rulesError, setRulesError] = useState(null);
  const [search, setSearch] = useState('');
  const [selectedRuleId, setSelectedRuleId] = useState(null);
  const [configText, setConfigText] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const load = async () => {
      setRulesLoading(true);
      setRulesError(null);
      setSelectedRuleId(null);
      setResult(null);
      try {
        const response = await analysisService.getRules(framework, {
          deviceType,
          includeExamples: true,
        });
        if (cancelled) return;
        if (response?.success === false) {
          throw new Error(response.error || '점검 항목을 불러오지 못했습니다.');
        }
        setRules(response?.rules || []);
      } catch (error) {
        if (!cancelled) {
          setRules([]);
          setRulesError(error.message);
        }
      } finally {
        if (!cancelled) setRulesLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [user, framework, deviceType]);

  const filteredRules = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return rules;
    return rules.filter(rule =>
      [rule.ruleId, rule.title, rule.description, rule.category]
        .filter(Boolean)
        .some(text => text.toLowerCase().includes(keyword))
    );
  }, [rules, search]);

  const selectedRule = rules.find(rule => rule.ruleId === selectedRuleId) || null;
  const vulnerableExamples = pickExamples(selectedRule?.vulnerabilityExamples, deviceType);
  const safeExamples = pickExamples(selectedRule?.safeExamples, deviceType);

  const selectRule = ruleId => {
    setSelectedRuleId(ruleId);
    setResult(null);
    setCheckError(null);
  };

  const runCheck = async () => {
    if (!selectedRule || !configText.trim()) return;
    setChecking(true);
    setCheckError(null);
    setResult(null);
    try {
      const checkResult = await analysisService.checkSingleRule(
        deviceType,
        configText,
        framework,
        selectedRule.ruleId
      );
      setResult(checkResult);
    } catch (error) {
      setCheckError(error.message);
    } finally {
      setChecking(false);
    }
  };

  if (!user) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
        <h2 className="text-xl font-semibold text-gray-900 mb-2">항목별 점검</h2>
        <p className="text-gray-600">
          관리자에게 사용 승인을 받은 계정으로 로그인해야 사용할 수 있습니다.
        </p>
        <p className="text-gray-500 text-sm mt-2">
          회원가입 후 관리자가 사용 기간을 지정해주면 그 기간 동안 로그인할 수 있습니다.
        </p>
      </div>
    );
  }

  const recommendations = result
    ? [...new Set(result.findings.map(f => f.recommendation).filter(Boolean))]
    : [];
  const statusView = result ? STATUS_VIEW[result.status] : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">항목별 점검</h1>
        <p className="text-gray-600 text-sm mt-1">
          점검할 항목을 고르고, 그 항목과 관련된 설정 부분만 붙여넣으면 해당 항목만 점검해서
          결과와 조치 방법을 알려드립니다.
        </p>
      </div>

      {/* 1. 장비 / 지침서 선택 */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block text-sm">
          <span className="text-gray-700 font-medium">장비</span>
          <select
            value={deviceType}
            onChange={e => setDeviceType(e.target.value)}
            className="mt-1 block w-full rounded-md border-gray-300 text-sm"
          >
            {deviceOptions.map(type => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-gray-700 font-medium">보안 지침서</span>
          <select
            value={framework}
            onChange={e => setFramework(e.target.value)}
            className="mt-1 block w-full rounded-md border-gray-300 text-sm"
          >
            {frameworkOptions.map(f => (
              <option key={f.id} value={f.id}>
                {f.id} · {f.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* 2. 점검 항목 목록 */}
        <div className="lg:col-span-2 bg-white rounded-lg shadow-sm border border-gray-200 flex flex-col max-h-[70vh]">
          <div className="p-3 border-b border-gray-200">
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="항목 번호·이름으로 검색 (예: N-01, SNMP)"
              className="block w-full rounded-md border-gray-300 text-sm"
            />
            <p className="text-xs text-gray-500 mt-2">
              {rulesLoading ? '불러오는 중…' : `${filteredRules.length}개 항목`}
            </p>
          </div>
          <ul className="overflow-y-auto divide-y divide-gray-100">
            {rulesError && (
              <li className="p-4 text-sm text-red-700">
                점검 항목을 불러오지 못했습니다: {rulesError}
                <br />
                분석 서버가 꺼져 있거나 주소가 바뀌었을 수 있습니다.
              </li>
            )}
            {!rulesLoading && !rulesError && filteredRules.length === 0 && (
              <li className="p-4 text-sm text-gray-500">해당하는 항목이 없습니다.</li>
            )}
            {filteredRules.map(rule => (
              <li key={rule.ruleId}>
                <button
                  onClick={() => selectRule(rule.ruleId)}
                  className={`w-full text-left px-3 py-2 hover:bg-blue-50 ${
                    rule.ruleId === selectedRuleId ? 'bg-blue-50 border-l-4 border-blue-500' : ''
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-gray-500">{rule.ruleId}</span>
                    {rule.severity && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                          SEVERITY_STYLE[rule.severity] || 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {rule.severity}
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-gray-900">{rule.title}</div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* 3. 설정 입력 + 결과 */}
        <div className="lg:col-span-3 space-y-4">
          {!selectedRule ? (
            <div className="bg-white rounded-lg shadow-sm border border-dashed border-gray-300 p-8 text-center text-gray-500 text-sm">
              왼쪽 목록에서 점검할 항목을 선택하세요.
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 space-y-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm text-gray-500">{selectedRule.ruleId}</span>
                  <h2 className="text-lg font-semibold text-gray-900">{selectedRule.title}</h2>
                </div>
                <p className="text-sm text-gray-700 mt-1">{selectedRule.description}</p>
                <p className="text-xs text-gray-500 mt-1">
                  {[selectedRule.category, selectedRule.reference].filter(Boolean).join(' · ')}
                </p>
              </div>

              {vulnerableExamples.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer text-gray-700">취약한 설정 예시</summary>
                  <pre className="mt-1 bg-gray-50 rounded p-2 text-xs overflow-x-auto">
                    {vulnerableExamples.join('\n')}
                  </pre>
                </details>
              )}

              <label className="block text-sm">
                <span className="text-gray-700 font-medium">점검할 설정</span>
                <textarea
                  value={configText}
                  onChange={e => setConfigText(e.target.value)}
                  rows={8}
                  spellCheck={false}
                  placeholder={'이 항목과 관련된 설정 부분을 붙여넣으세요.\n예) line vty 0 4\n     transport input telnet'}
                  className="mt-1 block w-full rounded-md border-gray-300 font-mono text-xs"
                />
              </label>
              <p className="text-xs text-gray-500">
                입력한 설정 범위 안에서만 판정합니다. 관련 설정이 빠져 있으면 &quot;설정 없음&quot;으로 보고
                취약으로 판정될 수 있으니 관련 구간을 빠짐없이 넣어주세요.
              </p>

              <div className="flex gap-2">
                <button
                  onClick={runCheck}
                  disabled={checking || !configText.trim()}
                  className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium disabled:opacity-50"
                >
                  {checking ? '점검 중…' : '이 항목 점검'}
                </button>
                <button
                  onClick={() => {
                    setConfigText('');
                    setResult(null);
                    setCheckError(null);
                  }}
                  className="px-4 py-2 rounded-md bg-gray-100 text-gray-700 text-sm"
                >
                  지우기
                </button>
              </div>

              {checkError && (
                <div className="rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-800">
                  점검에 실패했습니다: {checkError}
                </div>
              )}
            </div>
          )}

          {result && statusView && (
            <div className={`rounded-lg border p-4 space-y-3 ${statusView.box}`}>
              <div className={`flex items-center gap-2 ${statusView.text}`}>
                <span className="text-xl font-bold">{statusView.label}</span>
                <span className="text-sm">{statusView.summary}</span>
              </div>

              {result.status === 'failed' && (
                <>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-1">발견된 내용</h3>
                    <ul className="space-y-2">
                      {result.findings.map((finding, index) => (
                        <li key={index} className="bg-white rounded border border-red-200 p-2 text-sm">
                          {finding.line > 0 && (
                            <span className="text-xs text-gray-500 mr-2">{finding.line}번째 줄</span>
                          )}
                          {finding.matchedText && (
                            <code className="text-xs bg-red-50 px-1 rounded">{finding.matchedText}</code>
                          )}
                          {finding.description && (
                            <p className="text-gray-700 mt-1">{finding.description}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-1">조치 방법</h3>
                    {recommendations.length > 0 ? (
                      <ul className="list-disc pl-5 text-sm text-gray-800 space-y-1">
                        {recommendations.map(text => (
                          <li key={text}>{text}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-gray-600">분석 엔진이 조치 방법을 돌려주지 않았습니다.</p>
                    )}
                    {safeExamples.length > 0 && (
                      <div className="mt-2">
                        <p className="text-xs text-gray-600">권장 설정 예시</p>
                        <pre className="mt-1 bg-white rounded border border-gray-200 p-2 text-xs overflow-x-auto">
                          {safeExamples.join('\n')}
                        </pre>
                      </div>
                    )}
                  </div>
                </>
              )}

              {(result.status === 'passed' || result.status === 'skipped') && (
                <p className="text-sm text-gray-700">
                  {(result.passed[0] || result.skipped[0])?.reason}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ItemCheck;
