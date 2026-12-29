import { useEffect, useState } from "react";
import { type OverviewLevel, type OverviewReport, type OverviewRow, useApi } from "../api";
import { count, isoDate, slashDateTime as dateTime } from "../format";

function yesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return isoDate(d);
}

const LEVEL_CLASS: Record<string, string> = { bad: "lv-bad", warn: "lv-warn", good: "lv-good" };
/** 색만으로 구분하지 않도록 기호를 같이 붙인다. */
const LEVEL_ICON: Record<string, string> = { bad: "✕", warn: "!", good: "✓", "": "✓" };

/** 서비스 상태 신호등: 줄 하나 = 기호 + 이름 + 값 (일간 메일과 같은 순서). */
const LIGHTS: { sec: string; key: string; label: string }[] = [
  { sec: "service", key: "sync", label: "인허가 수집" },
  { sec: "service", key: "failed_jobs", label: "배치 작업" },
  { sec: "service", key: "push", label: "푸시" },
  { sec: "service", key: "errors_5xx", label: "서버 오류" },
  { sec: "service", key: "load", label: "서버 부하" },
  { sec: "support", key: "open_contacts", label: "답 안 한 문의" },
];

function findRow(rep: OverviewReport | null | undefined, sec: string, key: string): OverviewRow | undefined {
  return rep?.sections.find((s) => s.key === sec)?.rows.find((r) => r.key === key);
}

function shortDay(d: string): string {
  const [, m, day] = d.split("-");
  return `${Number(m)}/${Number(day)}`;
}

/** 14일 막대그래프. 마지막 막대(오늘)만 진한 색, 막대에 마우스를 올리면 날짜와 값. */
function Bars({ days, values, unit }: { days: string[]; values: number[]; unit: string }) {
  const w = 14 * 12;
  const h = 40;
  const max = Math.max(...values, 0);
  return (
    <svg className="bars" viewBox={`0 0 ${w} ${h + 1}`} preserveAspectRatio="none" role="img" aria-label="최근 14일">
      {values.map((v, i) => {
        const bh = max > 0 && v > 0 ? Math.max(3, (v / max) * h) : 0;
        const x = i * 12;
        return (
          <g key={days[i] ?? i}>
            <title>{`${days[i] ?? ""} ${count(v)}${unit}`}</title>
            <rect x={x} y={0} width={12} height={h} fill="transparent" />
            {bh > 0 && (
              <rect x={x + 1} y={h - bh} width={10} height={bh} rx={2} className={i === values.length - 1 ? "bar-now" : "bar"} />
            )}
          </g>
        );
      })}
      <line x1={0} x2={w} y1={h + 0.5} y2={h + 0.5} className="bar-base" />
    </svg>
  );
}

/**
 * 오늘의 요약 (DW 2026-12-29 "한눈에 안 들어와" 반영).
 * 위에서부터: 한 줄 요약 → 확인할 것 → 핵심 숫자 5개(오늘 지금까지 + 어제 + 14일 막대) → 서비스 신호등 → 접힌 자세한 표.
 * 줄·문구·색은 오픈콜 서버가 정한다. 일간 메일과 같은 계산이다 (docs/BACKOFFICE_STATS.md "오늘의 요약").
 */
export default function OverviewCard() {
  const today = useApi<OverviewReport>("/api/opencall/overview");
  const prev = useApi<OverviewReport>(`/api/opencall/overview?date=${yesterday()}`);
  const notConfigured = today.error?.code === "not_configured";
  // 메일의 "백오피스에서 보기"(#overview-돈 등)로 들어오면 자세한 표를 펼친다.
  const [open, setOpen] = useState(() => window.location.hash.startsWith("#overview-"));
  useEffect(() => {
    const onHash = () => window.location.hash.startsWith("#overview-") && setOpen(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const reload = () => {
    today.reload();
    prev.reload();
  };

  const t = today.data;
  const y = prev.data;
  const lv: OverviewLevel = !t || t.alerts.length === 0 ? "good" : t.alerts.some((a) => a.level === "bad") ? "bad" : "warn";

  return (
    <section className="card overview" id="overview">
      <header className="card-head">
        <h2>오늘의 요약</h2>
        <button type="button" onClick={reload} disabled={today.loading}>
          {today.loading ? "불러오는 중…" : "새로고침"}
        </button>
      </header>

      {today.loading && !t && <p className="muted">불러오는 중…</p>}
      {!today.loading && notConfigured && <p className="notice">오픈콜 관리자 API 가 아직 연결되지 않았습니다.</p>}
      {!today.loading && today.error && !notConfigured && (
        <p className="notice error">
          {today.error.status === 404 ? "오픈콜 서버에 아직 이 기능이 배포되지 않았습니다." : today.error.message}
        </p>
      )}

      {t && (
        <>
          <div className={`summary lv-${lv}`}>
            <span className={`dot dot-${lv}`} aria-hidden>
              {LEVEL_ICON[lv]}
            </span>
            <strong>{t.summary}</strong>
            <span className="muted small">
              {" "}
              · 오늘 {dateTime(t.generated_at)}까지{y && ` · 어제는 ${y.summary}`}
            </span>
          </div>
          {t.alerts.length > 0 && (
            <ul className="alerts">
              {t.alerts.map((a) => (
                <li key={`${a.section}-${a.row}`}>
                  <span className={`dot dot-${a.level}`} aria-hidden>
                    {LEVEL_ICON[a.level]}
                  </span>
                  <a href={`#overview-${a.section}`} onClick={() => setOpen(true)}>
                    {a.text}
                  </a>
                </li>
              ))}
            </ul>
          )}

          {t.trend && (
            <div className="kpis">
              {t.trend.series.map((s) => {
                const now = s.values[s.values.length - 1] ?? 0;
                const before = s.values[s.values.length - 2];
                return (
                  <div key={s.key} className="kpi">
                    <div className="muted small">{s.label}</div>
                    <div className="kpi-value">
                      {count(now)}
                      <span className="kpi-unit">{s.unit}</span>
                    </div>
                    <div className="muted small">{before !== undefined ? `어제 ${count(before)}${s.unit}` : " "}</div>
                    <Bars days={t.trend!.days} values={s.values} unit={s.unit} />
                    <div className="bars-axis muted">
                      <span>{shortDay(t.trend!.days[0] ?? "")}</span>
                      <span>오늘</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="lights">
            {LIGHTS.map((l) => {
              const r = findRow(t, l.sec, l.key);
              if (!r) return null;
              const level = r.level ?? "";
              return (
                <div key={l.key} className="light" title={r.note ?? ""}>
                  <span className={`dot dot-${level || "good"}`} aria-hidden>
                    {LEVEL_ICON[level]}
                  </span>
                  <span>{l.label}</span>
                  <span className="muted small">{r.value}</span>
                </div>
              );
            })}
          </div>

          <details className="overview-details" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
            <summary>자세히 보기 (오늘 지금까지 / 어제, 일간 메일과 같은 줄)</summary>
            {t.sections.map((sec) => (
              <div key={sec.key} id={`overview-${sec.key}`} className="overview-section">
                <h3>{sec.title}</h3>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>항목</th>
                        <th className="num">오늘 (지금까지)</th>
                        <th className="num">어제</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sec.rows.map((r) => {
                        const p = findRow(y, sec.key, r.key);
                        return (
                          <tr key={r.key}>
                            <td>
                              {r.label}
                              {r.note && <div className="muted small">{r.note}</div>}
                            </td>
                            <td className={`num ${LEVEL_CLASS[r.level ?? ""] ?? ""}`}>{r.value}</td>
                            <td className={`num muted ${LEVEL_CLASS[p?.level ?? ""] ?? ""}`}>
                              {p ? p.value : prev.loading ? "…" : "-"}
                              {p?.note && p.note !== r.note && <div className="small">{p.note}</div>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
            <p className="muted small">
              매일 아침 일간 메일은 어제 칸과 같은 내용입니다. "(지금)"이 붙은 줄은 하루 합계가 아니라 지금 상태라 두 칸이 같습니다.
            </p>
          </details>
        </>
      )}
    </section>
  );
}
