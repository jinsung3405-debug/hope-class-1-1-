# 해람제 부스 방명록

희망중 축제 부스용 체크리스트 겸 방명록입니다. 학생마다 한 번만 참여할 수 있고, 1·11·111번째 방문자에게 젤리 당첨 화면이 나옵니다. 기록은 구글시트에 저장됩니다.

> **학생 명단, 비밀번호, 시트 주소와 암호는 이 저장소에 올리지 않습니다.** 모두 Vercel 환경변수에만 넣습니다.

## 구조

| 파일 | 역할 |
| --- | --- |
| `index.html`, `style.css`, `app.js` | 화면 |
| `api/login.js` | 비밀번호 확인, 기기 잠금 해제와 잠금 |
| `api/roster.js` | 잠금을 푼 기기에만 명단 전달 |
| `api/sheet.js` | 앱스스크립트 호출 (취소와 초기화는 선생님 권한 필요) |
| `google-apps-script/Code.gs` | 구글시트에 붙여넣는 코드 |

## Vercel 배포

1. Vercel에서 **Add New > Project**로 이 저장소를 가져옵니다.
2. **Root Directory**를 `festival-booth`로 지정합니다. Framework Preset은 **Other**입니다.
3. **Environment Variables**에 아래 네 개를 넣고 배포합니다. 형식은 `.env.example`을 참고하세요.

| 이름 | 값 |
| --- | --- |
| `TEACHER_PASSWORD` | 선생님 비밀번호 |
| `SHEET_URL` | 앱스스크립트 웹 앱 주소 (`/exec`로 끝남) |
| `SHEET_TOKEN` | `Code.gs`의 `TOKEN`과 같은 값 |
| `ROSTER_JSON` | 반별 `[번호, 이름]` 목록 |

환경변수를 바꾼 뒤에는 다시 배포해야 적용됩니다.

## 구글시트 연결

1. 구글시트에서 **확장 프로그램 > Apps Script**를 열고 `Code.gs`를 붙여넣은 뒤 `TOKEN`을 `SHEET_TOKEN`과 같은 값으로 바꿉니다.
2. **배포 > 새 배포 > 웹 앱**, 실행 계정 **나**, 액세스 권한 **모든 사용자**로 배포합니다.
3. 웹 앱의 **선생님 > 구글시트 연결 > 지금 확인하기**로 확인합니다.
