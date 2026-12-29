import { type OverviewReport, type OverviewRow, useApi } from "../api";
import { dateTime, isoDate } from "../format";

function yesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return isoDate(d);
}

const LEVEL_CLASS: Record<string, string> = { bad: "lv-bad", warn: "lv-warn", good: "lv-good" };

/**
 * 오늘의 요약: 매일 아침 일간 메일과 같은 줄을 오늘(지금까지)과 어제로 나란히 보여 준다.
 * 줄·문구·색은 오픈콜 서버가 정한다 (docs/BACKOFFICE_STATS.md "오늘의 요약").
 */
export default function OverviewCard() {
  const today = useApi<OverviewReport>("/api/opencall/overview");
  const prev = useApi<OverviewReport>(`/api/opencall/overview?date=${yesterday()}`);
  const notConfigured = today.error?.code === "not_configured";
  const reload = () => {
    today.reload();
    prev.reload();
  };

  const t = today.data;
  const y = prev.data;
  const prevRow = (sec: string, key: string): OverviewRow | undefined =>
    y?.sections.find((s) => s.key === sec)?.rows.find((r) => r.key === key);
  const bad = t?.alerts.some((a) => a.level === "bad");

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
          <div className={`summary ${t.alerts.length === 0 ? "lv-good" : bad ? "lv-bad" : "lv-warn"}`}>
            <strong>{t.summary}</strong>
            <span className="muted small"> · 오늘 {dateTime(t.generated_at)}까지</span>
            {y && (
              <span className="muted small">
                {" "}
                · 어제는 {y.summary}
              </span>
            )}
          </div>
          {t.alerts.length > 0 && (
            <ul className="alerts">
              {t.alerts.map((a) => (
                <li key={`${a.section}-${a.row}`} className={LEVEL_CLASS[a.level] ?? ""}>
                  <a href={`#overview-${a.section}`}>{a.text}</a>
                </li>
              ))}
            </ul>
          )}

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
                      const p = prevRow(sec.key, r.key);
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
            기간별 추이는 아래 카드에서 봅니다.
          </p>
        </>
      )}
    </section>
  );
}
