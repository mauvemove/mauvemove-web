import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ApiError,
  type MemberContactInfo,
  type MemberDetail,
  type MemberList,
  PROVIDER_NAMES,
  TIERS,
  TIER_NAMES,
  type Tier,
  apiSend,
  useApi,
} from "../api";
import { count, phone, shortArea, slashDateTime, slashDay, won } from "../format";

const PAGE_SIZE = 50;

const TIER_CLASS: Record<Tier, string> = { guest: "badge", regular: "badge good", premium: "badge good", free: "badge" };

/** 목록에서 등급·로그인은 기호로 (DW 2026-12-29). 마우스를 올리면 이름이 보이고, 목록 위에 범례가 있다. */

const PROVIDER_MARK: Record<string, string> = { kakao: "K", naver: "N", google: "G", apple: "A", device: "?", web: "W", test: "T" };

function TierMark({ tier }: { tier: Tier }) {
  const name = TIER_NAMES[tier] ?? tier;
  return (
    <span className={`tier-mark tier-${tier}`} title={name} role="img" aria-label={name} />
  );
}

function ProviderMarks({ list }: { list: string[] }) {
  if (list.length === 0) return <>-</>;
  return (
    <span className="provider-marks">
      {list.map((p) => {
        const name = PROVIDER_NAMES[p] ?? p;
        return (
          <span key={p} className={`provider-mark pv-${p}`} title={name} aria-label={name}>
            {PROVIDER_MARK[p] ?? p.slice(0, 1).toUpperCase()}
          </span>
        );
      })}
    </span>
  );
}

function areasText(areas: string[]): string {
  if (areas.length === 0) return "-";
  const first = shortArea(areas[0]!);
  return areas.length === 1 ? first : `${first} 외 ${areas.length - 1}`;
}

const SUB_STATUS: Record<string, string> = {
  active: "이용 중",
  grace: "결제 실패·유예",
  on_hold: "결제 보류",
  paused: "일시 중지",
  pending: "대기",
  expired: "끝남",
  revoked: "환불·취소",
};

const PLAN_NAMES: Record<string, string> = { regular: "정기 업종 1개", regular_all: "정기 모든 업종", premium: "프리미엄" };

const CONTACT_STATUS: Record<string, string> = { open: "답 안 함", answered: "답함", closed: "닫음" };

const day = slashDay;
const dateTime = slashDateTime;

/** 오픈콜 회원조회 (조회만): 검색 → 목록 → 한 명 보기. 연락처는 가려져 있고 "전체 보기"를 누르면 열린다 (본 기록이 남는다). */
export default function OpencallMembersPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const tier = (TIERS as string[]).includes(params.get("tier") ?? "") ? (params.get("tier") as Tier) : "";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const test = params.get("test") === "1";
  const page = Math.max(0, Number(params.get("page")) || 0);
  const selected = /^[1-9]\d*$/.test(params.get("id") ?? "") ? Number(params.get("id")) : null;
  const [draft, setDraft] = useState(q);

  const set = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    setParams(next);
  };

  const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
  if (q) query.set("q", q);
  if (tier) query.set("tier", tier);
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  if (test) query.set("test", "1");
  const list = useApi<MemberList>(`/api/opencall/members?${query}`);
  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const notConfigured = list.error?.code === "not_configured";

  const search = (e: FormEvent) => {
    e.preventDefault();
    if (draft.trim() === q) list.reload();
    else set({ q: draft.trim(), page: null, id: null });
  };

  return (
    <>
      <h1>오픈콜 회원</h1>
      <section className="card">
        <header className="card-head">
          <form className="filters" onSubmit={search}>
            <input
              type="text"
              value={draft}
              maxLength={100}
              placeholder="회원번호 · 이메일 · 전화번호 · 닉네임 · 상호"
              onChange={(e) => setDraft(e.target.value)}
              aria-label="검색어"
            />
            <button type="submit" className="primary">
              찾기
            </button>
            <label className="inline">
              등급
              <select value={tier} onChange={(e) => set({ tier: e.target.value, page: null })}>
                <option value="">전체</option>
                {TIERS.map((t) => (
                  <option key={t} value={t}>
                    {TIER_NAMES[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline">
              가입일
              <input type="date" value={from} max={to || undefined} onChange={(e) => set({ from: e.target.value, page: null })} />~
              <input type="date" value={to} min={from || undefined} onChange={(e) => set({ to: e.target.value, page: null })} />
            </label>
            <label className="inline">
              <input type="checkbox" checked={test} onChange={(e) => set({ test: e.target.checked ? "1" : null, page: null })} />
              테스트 계정도
            </label>
          </form>
          <span className="muted small">{list.data && `${count(total)}명`}</span>
        </header>
        <p className="legend muted small">
          등급 {TIERS.map((t) => (
            <span key={t}>
              <TierMark tier={t} /> {TIER_NAMES[t]}{" "}
            </span>
          ))}
          · 로그인 {["kakao", "naver", "google", "apple", "device", "web"].map((p) => (
            <span key={p}>
              <ProviderMarks list={[p]} /> {PROVIDER_NAMES[p]}{" "}
            </span>
          ))}
        </p>

        {!list.loading && notConfigured && <p className="notice">오픈콜 관리자 API 가 아직 연결되지 않았습니다.</p>}
        {!list.loading && list.error && !notConfigured && <p className="notice error">{list.error.message}</p>}
        {list.loading && !list.data && <p className="muted">불러오는 중…</p>}
        {list.data && items.length === 0 && <p className="muted">조건에 맞는 회원이 없습니다.</p>}

        {items.length > 0 && (
          <div className="table-scroll">
            <table className="members">
              <thead>
                <tr>
                  <th className="num">번호</th>
                  <th>닉네임</th>
                  <th className="center">등급</th>
                  <th>로그인</th>
                  <th className="email">이메일</th>
                  <th>지역</th>
                  <th>가입</th>
                  <th>최근 접속</th>
                </tr>
              </thead>
              <tbody>
                {items.map((m) => (
                  <tr key={m.id} className={m.id === selected ? "row-on" : undefined}>
                    <td className="num">{m.id}</td>
                    <td>
                      <button type="button" className="link" onClick={() => set({ id: String(m.id) })}>
                        {m.nickname || `회원 ${m.id}`}
                      </button>
                      {m.is_test && <span className="badge"> 테스트</span>}
                      {m.deleted && <span className="badge bad"> 탈퇴</span>}
                    </td>
                    <td className="center">
                      <TierMark tier={m.tier} />
                    </td>
                    <td>
                      <ProviderMarks list={m.providers} />
                    </td>
                    <td className="mono email" title={m.email}>
                      {m.email || "-"}
                    </td>
                    <td>{areasText(m.areas)}</td>
                    <td>{day(m.created_at)}</td>
                    <td>{dateTime(m.last_active_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {list.data && total > PAGE_SIZE && (
          <div className="pager">
            <button type="button" disabled={page === 0} onClick={() => set({ page: page > 1 ? String(page - 1) : null })}>
              이전
            </button>
            <span className="muted small">
              {count(page * PAGE_SIZE + 1)}–{count(Math.min(total, (page + 1) * PAGE_SIZE))} / {count(total)}
            </span>
            <button type="button" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => set({ page: String(page + 1) })}>
              다음
            </button>
          </div>
        )}
      </section>

      {selected !== null && <MemberDetailCard key={selected} id={selected} onClose={() => set({ id: null })} />}
    </>
  );
}

function MemberDetailCard({ id, onClose }: { id: number; onClose: () => void }) {
  const loaded = useApi<MemberDetail>(`/api/opencall/members/${id}`);
  const [info, setInfo] = useState<MemberContactInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);

  const reveal = async () => {
    setBusy(true);
    setError(null);
    try {
      setInfo(await apiSend<MemberContactInfo>("POST", `/api/opencall/members/${id}/reveal`, {}));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "알 수 없는 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const m = loaded.data;
  return (
    <section className="card" ref={ref} aria-live="polite">
      <header className="card-head">
        <h2>
          회원 {id}번 {m && <span className={TIER_CLASS[m.tier] ?? "badge"}>{TIER_NAMES[m.tier] ?? m.tier}</span>}
          {m?.is_test && <span className="badge"> 테스트</span>}
          {m?.deleted_at && <span className="badge bad"> 탈퇴 {day(m.deleted_at)}</span>}
        </h2>
        <button type="button" onClick={onClose}>
          접기
        </button>
      </header>

      {loaded.loading && !m && <p className="muted">불러오는 중…</p>}
      {loaded.error && !m && <p className="notice error">{loaded.error.message}</p>}

      {m && (
        <>
          <dl className="facts detail-grid">
            <Fact label="닉네임" value={m.nickname || "-"} />
            <Fact label="이메일" value={m.email || "-"} mono />
            <Fact label="로그인" value={m.logins.map((l) => PROVIDER_NAMES[l.provider] ?? l.provider).join(" · ") || "-"} />
            <Fact label="가입" value={dateTime(m.created_at)} />
            <Fact label="최근 접속" value={dateTime(m.last_active_at)} />
            <Fact label="무료 명단" value={m.free_member ? "예" : "아니요"} />
            <Fact
              label="매일 푸시"
              value={m.push.daily_enabled ? `켜짐 · ${m.push.daily_time}` : "꺼짐"}
            />
            <Fact label="보관함" value={`${count(m.saved_stores)}곳`} />
            <Fact label="추천 코드" value={m.referral ? `${m.referral.code} (${day(m.referral.created_at)})` : "-"} />
          </dl>

          <div className="reveal-box">
            {info ? (
              <dl className="facts detail-grid">
                <Fact label="이메일 (전체)" value={info.emails.join(", ") || "-"} mono />
                <Fact label="휴대폰" value={phone(info.personal_phone) || "-"} mono />
                <Fact label="사업장 전화" value={phone(info.business_phone) || "-"} mono />
                <Fact label="생년월일" value={info.birth_date || "-"} />
              </dl>
            ) : (
              <>
                <button type="button" onClick={reveal} disabled={busy}>
                  {busy ? "여는 중…" : "연락처 전체 보기"}
                </button>
                <span className="muted small"> 누르면 이메일·전화번호·생년월일 원문이 보이고, 누가 봤는지 기록이 남습니다.</span>
              </>
            )}
            {error && <p className="notice error">{error}</p>}
          </div>

          <h3>지역·업종</h3>
          {m.selection ? (
            <p>
              {m.selection.nationwide ? "전국" : m.selection.areas.map(shortArea).join(", ")} · {m.selection.pack_names.join(", ") || "업종 없음"}
              <span className="muted small">
                {" "}
                · 저장 {dateTime(m.selection.updated_at)} · 최근 30일 지역 교체 {m.selection.swaps_30d}번
              </span>
            </p>
          ) : (
            <p className="muted">아직 고르지 않았습니다.</p>
          )}

          <h3>구독</h3>
          {m.subscriptions.length === 0 && m.grants.length === 0 ? (
            <p className="muted">스토어 구독·관리자 부여 없음</p>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>상품</th>
                    <th>상태</th>
                    <th>스토어</th>
                    <th>시작</th>
                    <th>이용 끝</th>
                    <th>비고</th>
                  </tr>
                </thead>
                <tbody>
                  {m.subscriptions.map((s, i) => (
                    <tr key={`s${i}`}>
                      <td>
                        {PLAN_NAMES[s.plan] ?? s.plan}
                        <div className="muted small mono">{s.product_code}</div>
                      </td>
                      <td>{SUB_STATUS[s.status] ?? s.status}</td>
                      <td>{s.channel === "apple" ? "App Store" : s.channel === "google" ? "Google Play" : s.channel}</td>
                      <td>{day(s.started_at)}</td>
                      <td>{day(s.access_until)}</td>
                      <td className="small">
                        {[
                          s.is_trial && "무료 체험",
                          !s.auto_renew && "자동 갱신 끔",
                          s.cancelled_at && `해지 ${day(s.cancelled_at)}`,
                          s.environment !== "production" && "테스트 결제",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "-"}
                      </td>
                    </tr>
                  ))}
                  {m.grants.map((g, i) => (
                    <tr key={`g${i}`}>
                      <td>{PLAN_NAMES[g.plan] ?? g.plan}</td>
                      <td>{g.revoked_at ? "회수함" : "부여"}</td>
                      <td>관리자</td>
                      <td>{day(g.starts_at)}</td>
                      <td>{g.expires_at ? day(g.expires_at) : "회수할 때까지"}</td>
                      <td className="small">{g.note || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {m.payments.length > 0 && (
            <>
              <h3>결제</h3>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>결제일</th>
                      <th>상품</th>
                      <th className="num">금액</th>
                      <th>상태</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.payments.map((p, i) => (
                      <tr key={i}>
                        <td>{dateTime(p.paid_at)}</td>
                        <td className="mono small">{p.product_code}</td>
                        <td className="num">{p.currency === "KRW" ? won(p.amount_krw) : `${p.amount} ${p.currency}`}</td>
                        <td>{p.status === "refunded" ? `환불 ${day(p.refunded_at)}` : "결제"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <h3>부가정보</h3>
          {m.profile ? (
            <dl className="facts detail-grid">
              <Fact label="상호" value={m.profile.business_name || "-"} />
              <Fact label="사업장 형태" value={m.profile.business_type || "-"} />
              <Fact label="사업장 주소" value={shortArea(m.profile.business_address) || "-"} />
              <Fact label="휴대폰" value={phone(m.profile.personal_phone) || "-"} mono />
              <Fact label="사업장 전화" value={phone(m.profile.business_phone) || "-"} mono />
              <Fact label="답장 메일" value={m.profile.email || "-"} mono />
              <Fact label="태어난 해" value={m.profile.birth_year ? String(m.profile.birth_year) : "-"} />
            </dl>
          ) : (
            <p className="muted">적지 않았습니다.</p>
          )}

          <h3>기기</h3>
          {m.devices.length === 0 ? (
            <p className="muted">등록된 기기 없음 (푸시를 받을 수 없음)</p>
          ) : (
            <ul>
              {m.devices.map((d, i) => (
                <li key={i}>
                  {d.platform === "ios" ? "아이폰" : d.platform === "android" ? "안드로이드" : d.platform} · 앱 {d.app_version || "-"} ·{" "}
                  {d.active ? "사용 중" : "꺼짐"} <span className="muted small">{dateTime(d.updated_at)}</span>
                </li>
              ))}
            </ul>
          )}

          <h3>문의</h3>
          {m.contacts.length === 0 ? (
            <p className="muted">없음</p>
          ) : (
            <ul>
              {m.contacts.map((c) => (
                <li key={c.id}>
                  <Link to={`/opencall/contacts?id=${c.id}`}>
                    {c.id}번 · {CONTACT_STATUS[c.status] ?? c.status}
                  </Link>{" "}
                  {c.snippet} <span className="muted small">{dateTime(c.created_at)}</span>
                </li>
              ))}
            </ul>
          )}

          <h3>최근 본 기록</h3>
          <p className="muted small">
            {m.views.map((v) => `${dateTime(v.created_at)} ${v.actor || "-"}${v.kind === "reveal" ? " (전체 보기)" : ""}`).join(" · ")}
          </p>
        </>
      )}
    </section>
  );
}

function Fact({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={mono ? "mono" : undefined}>{value}</dd>
    </div>
  );
}
