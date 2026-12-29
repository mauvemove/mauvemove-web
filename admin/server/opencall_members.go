package main

import (
	"net/http"
	"net/url"
	"strconv"
	"unicode/utf8"
)

// 오픈콜 회원조회 (DW 2026-12-29, 조회만). 오픈콜 쪽 API 는 opencall-server docs/MEMBERS.md.
// 연락처는 오픈콜이 가려서 준다. 원문은 "전체 보기"(POST .../reveal)로만 받고, 누가 봤는지는 오픈콜이 남긴다
// (BFF 가 X-Admin-User-Email 로 관리자 메일을 붙인다).

var memberTiers = map[string]bool{"guest": true, "regular": true, "premium": true, "free": true}

// handleOpencallMembers GET /api/opencall/members?q=&tier=&from=&to=&test=1&limit=&offset=
func (s *server) handleOpencallMembers(w http.ResponseWriter, r *http.Request) {
	in := r.URL.Query()
	q := url.Values{}
	if v := in.Get("q"); v != "" {
		if utf8.RuneCountInString(v) > 100 {
			writeError(w, http.StatusBadRequest, "bad_request", "검색어가 너무 깁니다.")
			return
		}
		q.Set("q", v)
	}
	if v := in.Get("tier"); v != "" {
		if !memberTiers[v] {
			writeError(w, http.StatusBadRequest, "bad_request", "등급 값이 올바르지 않습니다.")
			return
		}
		q.Set("tier", v)
	}
	for _, k := range []string{"from", "to"} {
		if v := in.Get(k); v != "" {
			if !isDate(v) {
				writeError(w, http.StatusBadRequest, "bad_request", "가입일은 YYYY-MM-DD 형식이어야 합니다.")
				return
			}
			q.Set(k, v)
		}
	}
	if in.Get("test") == "1" {
		q.Set("test", "1")
	}
	for key, max := range map[string]int{"limit": 100, "offset": 1_000_000} {
		if v := in.Get(key); v != "" {
			n, err := strconv.Atoi(v)
			if err != nil || n < 0 || n > max {
				writeError(w, http.StatusBadRequest, "bad_request", key+" 값이 올바르지 않습니다.")
				return
			}
			q.Set(key, v)
		}
	}
	s.callOpencall(w, r, http.MethodGet, "/api/admin/members", q, nil, "회원 목록")
}

// handleOpencallMember GET /api/opencall/members/{id} — 상세 (연락처 가림).
func (s *server) handleOpencallMember(w http.ResponseWriter, r *http.Request) {
	id, ok := memberID(w, r)
	if !ok {
		return
	}
	s.callOpencall(w, r, http.MethodGet, "/api/admin/members/"+id, nil, nil, "회원 정보")
}

// handleOpencallMemberReveal POST /api/opencall/members/{id}/reveal {} — 연락처 원문. 오픈콜이 본 사람을 남긴다.
// 화면에서 버튼을 눌러야만 부르도록 POST 이고, 다른 사이트 폼이 못 보내게 JSON 본문을 요구한다.
func (s *server) handleOpencallMemberReveal(w http.ResponseWriter, r *http.Request) {
	id, ok := memberID(w, r)
	if !ok {
		return
	}
	var in struct{}
	if !readJSONBody(w, r, &in) {
		return
	}
	s.callOpencall(w, r, http.MethodPost, "/api/admin/members/"+id+"/reveal", nil, map[string]string{}, "회원 연락처")
}

func memberID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := r.PathValue("id")
	if n, err := strconv.ParseInt(id, 10, 64); err != nil || n <= 0 {
		writeError(w, http.StatusBadRequest, "bad_request", "회원 번호가 올바르지 않습니다.")
		return "", false
	}
	return id, true
}

// handleOpencallOverview GET /api/opencall/overview?date=YYYY-MM-DD — 오늘의 요약 (일간 메일과 같은 줄).
func (s *server) handleOpencallOverview(w http.ResponseWriter, r *http.Request) {
	q := url.Values{}
	if v := r.URL.Query().Get("date"); v != "" {
		if !isDate(v) {
			writeError(w, http.StatusBadRequest, "bad_request", "date 는 YYYY-MM-DD 형식이어야 합니다.")
			return
		}
		q.Set("date", v)
	}
	s.proxyOpencall(w, r, "/api/admin/overview", q, "오늘의 요약")
}
