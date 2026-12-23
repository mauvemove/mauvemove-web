import { type FormEvent, useEffect, useState } from "react";
import { ApiError, type ReferralCode, type ReferralCodeList, apiSend, useApi } from "../api";
import { count, dateTime } from "../format";

const CODE_PATTERN = /^[a-z0-9]{1,10}$/;
const MEMO_MAX = 100;

/**
 * 등록한 추천 코드 (DW 2026-12-23): 여기 있고 켜진 코드만 가입자가 앱에서 넣을 수 있다.
 * 추가·수정(코드 글자, 메모)·켜고 끄기·삭제. 바꾼 뒤에는 서버가 돌려준 새 목록을 그대로 쓴다.
 */
export default function ReferralCodesCard({ onChanged }: { onChanged: () => void }) {
  const loaded = useApi<ReferralCodeList>("/api/opencall/referral-codes");
  const [codes, setCodes] = useState<ReferralCode[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newCode, setNewCode] = useState("");
  const [newMemo, setNewMemo] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editMemo, setEditMemo] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    if (loaded.data) setCodes(loaded.data.codes ?? []);
  }, [loaded.data]);

  const run = async (method: "POST" | "PATCH" | "DELETE", path: string, body: unknown, done?: () => void) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiSend<ReferralCodeList>(method, path, body);
      setCodes(res.codes ?? []);
      done?.();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "요청이 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    const code = newCode.trim().toLowerCase();
    if (!CODE_PATTERN.test(code)) {
      setError("추천 코드는 영문 소문자·숫자 1~10자입니다.");
      return;
    }
    void run("POST", "/api/opencall/referral-codes", { code, memo: newMemo.trim() }, () => {
      setNewCode("");
      setNewMemo("");
    });
  };

  const startEdit = (c: ReferralCode) => {
    setEditing(c.code);
    setEditCode(c.code);
    setEditMemo(c.memo);
    setDeleting(null);
    setError(null);
  };

  const save = (e: FormEvent, c: ReferralCode) => {
    e.preventDefault();
    const code = editCode.trim().toLowerCase();
    if (!CODE_PATTERN.test(code)) {
      setError("추천 코드는 영문 소문자·숫자 1~10자입니다.");
      return;
    }
    const body: { code?: string; memo?: string } = {};
    if (code !== c.code) body.code = code;
    if (editMemo.trim() !== c.memo) body.memo = editMemo.trim();
    if (body.code === undefined && body.memo === undefined) {
      setEditing(null);
      return;
    }
    void run("PATCH", `/api/opencall/referral-codes/${c.code}`, body, () => setEditing(null));
  };

  const notConfigured = loaded.error?.code === "not_configured";

  return (
    <section className="card" aria-live="polite">
      <header className="card-head">
        <h2>등록한 코드</h2>
        <form className="range" onSubmit={add}>
          <label>
            새 코드
            <input
              type="text"
              value={newCode}
              maxLength={10}
              placeholder="영문·숫자 10자까지"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(e) => setNewCode(e.target.value)}
            />
          </label>
          <label>
            메모
            <input
              type="text"
              value={newMemo}
              maxLength={MEMO_MAX}
              placeholder="어디에 쓰는 코드인지"
              onChange={(e) => setNewMemo(e.target.value)}
            />
          </label>
          <button type="submit" disabled={busy || !newCode.trim()}>
            추가
          </button>
        </form>
      </header>

      <p className="muted small">
        여기 있고 켜진 코드만 가입자가 앱에서 넣을 수 있습니다. 대문자로 넣어도 소문자 코드로 받습니다. 끄거나 지워도 이미 넣은
        사람의 기록은 남습니다.
      </p>

      {loaded.loading && !codes && <p className="muted">불러오는 중…</p>}
      {!loaded.loading && notConfigured && <p className="notice">오픈콜 관리자 API 가 아직 연결되지 않았습니다.</p>}
      {!loaded.loading && loaded.error && !notConfigured && <p className="notice error">{loaded.error.message}</p>}
      {error && <p className="notice error">{error}</p>}

      {codes && codes.length === 0 && <p className="muted">등록한 코드가 없습니다. 지금은 어떤 코드도 받지 않습니다.</p>}

      {codes && codes.length > 0 && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>코드</th>
                <th>메모</th>
                <th>상태</th>
                <th className="num">넣은 사람</th>
                <th>만든 때</th>
                <th>관리</th>
              </tr>
            </thead>
            <tbody>
              {codes.map((c) =>
                editing === c.code ? (
                  <tr key={c.code} className="row-on">
                    <td colSpan={6}>
                      <form className="range" onSubmit={(e) => save(e, c)}>
                        <label>
                          코드
                          <input
                            type="text"
                            value={editCode}
                            maxLength={10}
                            autoCapitalize="none"
                            spellCheck={false}
                            onChange={(e) => setEditCode(e.target.value)}
                          />
                        </label>
                        <label>
                          메모
                          <input type="text" value={editMemo} maxLength={MEMO_MAX} onChange={(e) => setEditMemo(e.target.value)} />
                        </label>
                        <button type="submit" disabled={busy}>
                          저장
                        </button>
                        <button type="button" onClick={() => setEditing(null)} disabled={busy}>
                          취소
                        </button>
                      </form>
                      {c.count > 0 && (
                        <p className="muted small">
                          코드 글자를 바꿔도 이미 넣은 {count(c.count)}명의 기록은 옛 코드 "{c.code}" 로 남습니다.
                        </p>
                      )}
                    </td>
                  </tr>
                ) : (
                  <tr key={c.code}>
                    <td className="mono">{c.code}</td>
                    <td>{c.memo || <span className="muted">-</span>}</td>
                    <td>{c.enabled ? <span className="badge good">받는 중</span> : <span className="badge">꺼짐</span>}</td>
                    <td className="num">{count(c.count)}</td>
                    <td>{dateTime(c.created_at)}</td>
                    <td>
                      {deleting === c.code ? (
                        <span className="range">
                          <span className="small">"{c.code}" 를 지울까요?</span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void run("DELETE", `/api/opencall/referral-codes/${c.code}`, {}, () => setDeleting(null))}
                          >
                            지우기
                          </button>
                          <button type="button" disabled={busy} onClick={() => setDeleting(null)}>
                            취소
                          </button>
                        </span>
                      ) : (
                        <span className="range">
                          <button type="button" disabled={busy} onClick={() => startEdit(c)}>
                            수정
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void run("PATCH", `/api/opencall/referral-codes/${c.code}`, { enabled: !c.enabled })}
                          >
                            {c.enabled ? "끄기" : "켜기"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setDeleting(c.code);
                              setEditing(null);
                            }}
                          >
                            삭제
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
