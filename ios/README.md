# 차례차례 퍼즐 앱스토어에 내기

맥에서 한 단계씩 따라 하면 돼요. 화면 이름은 Xcode 버전에 따라 조금 다를 수 있어요.

## 1. 준비
1. 맥의 App Store에서 **Xcode**를 설치해요(26 이상).
2. [애플 개발자 프로그램](https://developer.apple.com/programs/enroll/)에 가입해요(1년 99달러). 개인으로 가입하면 본명이 판매자 이름으로 공개돼요.
3. [저장소](https://github.com/puk840-hue/sunseo-puzzle)에서 초록색 **Code → Download ZIP**을 누르고 압축을 풀어요. `ios` 폴더만 따로 옮기면 안 돼요. 게임 파일이 바깥 폴더에 있어요.

## 2. 내 아이폰에서 먼저 해보기
1. `ios/Charye.xcodeproj`를 두 번 눌러 열어요.
2. 왼쪽 맨 위 **Charye** → **Signing & Capabilities** → **Team**에서 내 이름을 골라요.
3. `com.charyecharye.puzzle`을 쓸 수 없다고 나오면 Bundle Identifier를 다른 이름으로 바꿔요. 앱을 등록한 뒤에는 못 바꿔요.
4. 아이폰을 케이블로 연결하고, 위쪽에서 내 아이폰을 고른 뒤 ▶ 버튼을 눌러요.

확인할 것: 음악과 효과음, 진동, 복습 알림, 도전장 보내기, 앱을 껐다 켰을 때 기록이 남는지.

## 3. 앱 올리기
1. [App Store Connect](https://appstoreconnect.apple.com) → **앱 → + → 신규 앱**. 플랫폼 iOS, 언어 한국어, 번들 ID는 위와 같은 것, SKU는 `charye-1`.
2. Xcode 위쪽에서 **Any iOS Device**를 고르고 **Product → Archive → Distribute App → App Store Connect**.
3. 올라간 빌드를 App Store Connect의 1.0 버전에서 골라요.

## 4. 적을 내용

| 칸 | 내용 |
|---|---|
| 이름 | 차례차례 퍼즐 |
| 부제 | 밀면서 외우는 122가지 순서 |
| 카테고리 | 교육 (어린이 카테고리는 고르지 않기) |
| 가격 | 무료 |
| 키워드 | 순서,외우기,암기,슬라이드,숫자퍼즐,구구단,한글,주기율표,한국사,조선왕조,행성,학습,공부,두뇌 |
| 개인정보처리방침 URL | https://puk840-hue.github.io/sunseo-puzzle/privacy.html |
| 지원 URL | https://puk840-hue.github.io/sunseo-puzzle/support.html |
| 저작권 | 2027 (본인 이름) |
| 스크린샷 | `ios/store` 폴더의 `iphone-6.9`, `iphone-6.3`, `ipad-13` 그림을 크기에 맞는 칸에 |

### 설명
> 조각을 밀어 순서대로 놓다 보면 어느새 외워져요.
>
> 차례차례 퍼즐은 슬라이드 퍼즐로 순서를 익히는 학습 앱이에요. 한글 자음과 모음, 구구단, 태양계 행성, 조선 왕조, 주기율표까지 초등부터 고등 수준의 순서 122가지가 들어 있어요.
>
> • 연습, 도전, 마스터 3단계로 조금씩 외워요
> • 막히면 숫자와 힌트로 정답을 겹쳐 볼 수 있어요
> • 외울 내용을 붙여넣으면 나만의 퍼즐이 돼요
> • 2x2부터 10x10까지 숫자 퍼즐 81판
> • 매일 정한 시간에 복습 알림
> • 배경음악 6곡과 효과음 5가지
>
> 광고와 회원가입이 없고, 인터넷 없이도 할 수 있어요. 기록은 내 기기에만 저장돼요.

### 심사 메모 (영어로 붙여넣기)
> This is a self-contained learning app: players memorize ordered sequences (122 built-in sets, plus their own) by solving sliding puzzles. All content is bundled and works offline; no website is loaded. Native features: haptic feedback, a daily local review reminder (Settings > 복습 알림), the system share sheet, and on-device file storage. No account, ads, analytics, or purchases.

### 질문에 답하기
- **앱이 수집하는 개인정보**: 데이터를 수집하지 않음
- **연령 등급**: 폭력, 도박, 공포, 성적인 내용, 웹 자유 접속, 채팅, 사용자 게시물 모두 없음. 직접 만든 퍼즐은 내 기기에만 있고 남에게 공개되지 않아요.
- **어린이용 여부(Made for Kids)**: 해당 없음. 한번 승인되면 되돌릴 수 없어요.
- **암호화**: 묻는 창이 나오면 사용하지 않음
- **한국 법률 정보**: 비즈니스 → 계약 → 규정 준수에서 연락처를 확인해요. 사업자등록번호가 꼭 필요한지는 가입 후 애플에 확인하세요.

이름, 소개 글, 키워드에 "어린이용"이라는 말은 쓰지 마세요. 어린이 카테고리 앱만 쓸 수 있어요.

## 5. 새 버전을 낼 때
저장소를 다시 내려받고, Xcode의 **General → Identity**에서 Version(예: 1.1)과 Build(예: 2)를 올린 뒤 3번부터 다시 하면 돼요.
