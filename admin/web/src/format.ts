export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 오늘을 포함한 최근 days 일. */
export function recentRange(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to);
  from.setDate(to.getDate() - (days - 1));
  return { from: isoDate(from), to: isoDate(to) };
}

export function count(n: number): string {
  return n.toLocaleString("ko-KR");
}

export function won(n: number): string {
  return `${n.toLocaleString("ko-KR")}원`;
}

/** 광고 수익은 micros(1/1,000,000) 단위다. 통화는 광고 SDK 가 준 값 그대로다. */
export function micros(m: number): string {
  return (m / 1_000_000).toLocaleString("ko-KR", { maximumFractionDigits: 2 });
}

export function percent(part: number, total: number): string {
  if (total <= 0) return "-";
  return `${((part / total) * 100).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}%`;
}

/** "11월 20일 22:45" 처럼 짧은 시각. */
export function dateTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function duration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}초`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}분 ${s % 60}초`;
  return `${Math.floor(m / 60)}시간 ${m % 60}분`;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** "2026/12/29" (DW 2026-12-29 회원 화면 날짜 표기). */
export function slashDay(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
}

/** "2026/12/29 14:05". */
export function slashDateTime(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return `${slashDay(iso)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * 전화번호에 '-' 를 넣는다: 02-1234-5678 · 010-1234-5678 · 032-876-5432 · 050-6858-0606 · 1588-1234.
 * 이미 가려진 값(010-****-5678)이나 숫자가 아닌 값은 그대로 둔다. 오픈콜 서버 member.PhoneGroups 와 같은 규칙.
 */
export function phone(p: string): string {
  if (!/^[0-9]+$/.test(p) || p.length < 8) return p;
  if (p.length === 8 && !p.startsWith("0")) return `${p.slice(0, 4)}-${p.slice(4)}`;
  const head = p.startsWith("02") ? 2 : p.startsWith("050") && p.length === 12 ? 4 : 3;
  if (p.length <= head + 4) return p;
  return `${p.slice(0, head)}-${p.slice(head, p.length - 4)}-${p.slice(-4)}`;
}

const SIDO_SHORT: Record<string, string> = {
  서울특별시: "서울",
  부산광역시: "부산",
  대구광역시: "대구",
  인천광역시: "인천",
  광주광역시: "광주",
  대전광역시: "대전",
  울산광역시: "울산",
  세종특별자치시: "세종",
  경기도: "경기",
  강원도: "강원",
  강원특별자치도: "강원",
  충청북도: "충북",
  충청남도: "충남",
  전라북도: "전북",
  전북특별자치도: "전북",
  전라남도: "전남",
  경상북도: "경북",
  경상남도: "경남",
  제주특별자치도: "제주",
};

/** "인천광역시 연수구 송도동" → "인천 연수구 송도동" (DW 2026-12-29, 시·도는 앞 단어만). */
export function shortArea(a: string): string {
  const [first, ...rest] = a.trim().split(/\s+/);
  const s = SIDO_SHORT[first ?? ""];
  return s ? [s, ...rest].join(" ") : a;
}
