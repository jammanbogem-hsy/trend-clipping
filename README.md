# 📰 매일 트렌드 뉴스클리핑

하루 7건의 트렌드 뉴스(마케팅·AI·플랫폼 / AI·에듀테크·교육 / 사회·이슈)를 술술 읽는
이야기로 정리해 쌓아 두는 정적 아카이브. GitHub Pages에서 바로 서빙된다.

- 라이브: <https://jammanbogem-hsy.github.io/trend-clipping/>
- 원본 아카이브: Notion `📰 매일 트렌드 뉴스클리핑` 허브

## 구조

```
index.html          화면 골격 (헤더 · 날짜 내비 · 필터 · 카드 목록)
style.css           스타일 (흰 배경 + 컬러 낙서 아이콘 + 24px 카드)
app.js              데이터 로더 · 필터 · 검색 · URL 라우팅 (빌드 없음)
data/index.json     날짜 목록 (최신순)
data/posts/*.json   날짜별 클리핑 본문
.nojekyll           GitHub Pages가 Jekyll 없이 그대로 서빙
```

## data/index.json

```json
[
  {
    "date": "2026-12-10",
    "label": "2026년 12월 10일 (목)",
    "count": 7,
    "notionUrl": "https://app.notion.com/p/..."
  }
]
```

- `date` — `YYYY-MM-DD`. 파일 경로 `data/posts/{date}.json`과 반드시 일치.
- `label` — 화면에 보이는 제목. `YYYY년 M월 D일 (요일)` 형식.
- `count` — 그날 기사 수(카드 수와 같아야 함).
- `notionUrl` — 노션 원본 페이지 링크(없으면 `null` 또는 키 생략).
- 배열은 **최신 날짜가 위**로 오도록 정렬해 둔다.

## data/posts/YYYY-MM-DD.json

```json
{
  "date": "2026-12-10",
  "label": "2026년 12월 10일 (목)",
  "notionUrl": "https://app.notion.com/p/...",
  "items": [
    {
      "id": 1,
      "category": "마케팅·AI·플랫폼",
      "title": "기사 제목 그대로",
      "summary": "2~4문장 스토리텔링 요약. 문단 없이 한 덩어리 문자열.",
      "sources": [
        { "name": "산업종합저널 FA", "url": "https://..." }
      ]
    }
  ]
}
```

- `category` — 아래 세 값 중 하나만 쓴다(필터 칩과 1:1 대응).
  - `마케팅·AI·플랫폼`
  - `AI·에듀테크·교육`
  - `사회/이슈 트렌드`
- `id` — 그날 안에서 1부터 증가. 화면에 `01`, `02`로 표시된다.
- `sources[].name` — 언론사/매체 이름(버튼 라벨). `sources[].url` — 원문 링크.
  여러 개면 버튼이 여러 개로 나온다.

## 하루치 추가하기

```bash
git clone https://github.com/jammanbogem-hsy/trend-clipping.git
cd trend-clipping

# 1) data/posts/YYYY-MM-DD.json 작성
# 2) data/index.json 맨 위에 새 날짜 항목 추가 (최신순 유지)

git add -A
git commit -m "Add YYYY-MM-DD clipping"
git push origin main
```

푸시 후 1~2분 안에 Pages 빌드가 끝나고 사이트에 반영된다.

## 화면 기능

- 날짜 알약 내비 (최신순) + `?date=YYYY-MM-DD`, `#YYYY-MM-DD` 링크 지원
- 카테고리 필터 (`전체` / `마케팅·AI·플랫폼` / `AI·에듀테크·교육` / `사회/이슈 트렌드`)
- 키워드 검색: 기본은 선택한 날짜 안에서, `전체 기간`을 켜면 모든 날짜에서 검색(결과는 날짜별로 묶임)
- 단축키: `/` 검색 포커스, `←` `→` 이전/다음 날짜, `Esc` 검색어 지우기
