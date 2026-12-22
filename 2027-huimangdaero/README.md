# 2027년 희망대로 겨울방학 인재 육성 캠프 <공연 예술 진로>

코스, 참가자, 안무가 소개를 보여 주는 웹앱입니다. 빌드 과정이 없습니다.

| 파일 | 내용 |
|---|---|
| `index.html` | 화면 구성과 안무가 소개 |
| `style.css` | 디자인 |
| `app.js` | 코스 내용, 탭, 지도 그리기 |
| `map-data.js` | 도보 지도 데이터 |
| `api/crew.mjs` | 입장 코드를 확인하고 명단을 보내는 함수 |

## Vercel 배포

1. Vercel에서 **Add New → Project**로 이 저장소를 가져옵니다.
2. **Root Directory**를 `2027-huimangdaero`로, **Framework Preset**을 `Other`로 정합니다.
3. **Environment Variables**에 아래 값을 넣고 배포합니다.

| 이름 | 값 |
|---|---|
| `CREW_CODE` | 참가자에게만 알려 줄 입장 코드(8자 이상, 추측하기 어렵게) |
| `CREW_LIST` | `이름,반,동아리;이름,반,동아리` |
| `CREW_TEACHERS` | 인솔교사 표시 문구 |

환경 변수를 바꾼 뒤에는 다시 배포해야 반영됩니다.

**학생 이름을 이 저장소의 파일에 적지 마세요.** 저장소가 공개되어 있습니다.

made by 기술교사 이진성
