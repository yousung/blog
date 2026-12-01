---
title: "자바스크립트 디바운스 스로틀 차이, 검색 자동완성과 스크롤에서 고르는 기준 (예시 코드)"
slug: "debounce-throttle-javascript"
author: "감성개발자"
date: "2026-12-01"
summary: "자바스크립트 디바운스와 스로틀의 차이를 검색 자동완성과 스크롤 두 장면으로 나눠 봅니다. leading·trailing 옵션이 실제 호출 시점을 어떻게 바꾸는지, AbortController와 함께 쓰는 자동완성 패턴, requestAnimationFrame과 scrollend를 언제 쓰는지, React에서 디바운스가 조용히 깨지는 이유를 동작하는 코드와 함께 짚습니다."
oneLineSummary: "디바운스는 멈출 때까지 기다리고, 스로틀은 멈추지 않아도 일정한 간격으로 실행합니다. 어느 쪽인지는 사용자가 무엇을 보고 있느냐로 정해집니다."
tags: ["JavaScript", "프론트엔드", "React", "성능", "개발팁"]
status: "published"
---

"디바운스든 스로틀이든 호출 횟수 줄이는 거니까 아무거나 쓰면 된다." 코드 리뷰에서 꽤 자주 듣는 말입니다. 반은 맞습니다. 둘 다 너무 자주 불리는 함수를 덜 부르게 만드는 기법이니까요. 그런데 나머지 반이 틀려서 생기는 버그가 생각보다 오래 갑니다. 스크롤 위치에 따라 헤더를 접는 코드에 디바운스를 걸면, 사용자가 스크롤을 멈출 때까지 헤더가 꿈쩍도 하지 않습니다. 반대로 검색 자동완성에 스로틀을 걸면 아직 다 치지도 않은 "자바스"로 요청이 날아갑니다. 둘 다 "동작은 하는" 코드라서 테스트에서는 잘 안 걸립니다.

자바스크립트 디바운스 스로틀 차이를 한 문장으로 줄이면 이렇습니다. **디바운스(debounce)는 호출이 멈출 때까지 기다렸다가 한 번 실행하고, 스로틀(throttle)은 호출이 계속되는 동안에도 정해진 간격마다 실행합니다.** MDN 용어집도 같은 선을 긋습니다. 스로틀은 연속되는 호출에 최대 실행 빈도를 강제하고, 디바운스는 호출이 일정 시간 멈추기를 기다려 여러 번의 시끄러운 호출을 하나로 합친다고 설명합니다.

이 글은 그 한 문장을 실제 코드에서 어떻게 고르는지로 풀어 봅니다. 검색 자동완성과 스크롤이라는 두 장면을 기준으로 삼고, 옵션 하나가 실행 시점을 어떻게 바꾸는지, React에서는 무엇이 깨지는지까지 이어 가겠습니다.

![디바운스와 스로틀의 실행 간격 차이를 나타낸 일러스트](/images/tistory/debounce-throttle-javascript/1.jpg)

*일러스트: 몰려드는 호출을 한 번으로 합치는 디바운스와, 일정한 간격으로 실행하는 스로틀*

## 디바운스와 스로틀 차이, 같은 입력에 걸어 보면

말로만 보면 헷갈리니 같은 입력을 놓고 비교해 보겠습니다. 사용자가 2초 동안 쉬지 않고 이벤트를 만든다고 가정합니다. 타이핑이든 스크롤이든 상관없습니다. 대기 시간은 둘 다 300ms로 잡습니다.

- **디바운스(trailing)**: 2초 내내 아무 일도 일어나지 않습니다. 마지막 이벤트가 끝나고 300ms가 지나서야 딱 한 번 실행됩니다. 사용자가 손을 떼지 않는 한 실행은 계속 미뤄집니다.
- **스로틀(leading)**: 첫 이벤트에서 바로 한 번 실행하고, 그 뒤로는 300ms마다 한 번씩 실행합니다. 2초 동안 대략 일곱 번 정도 실행되고, 사용자는 화면이 계속 따라오는 걸 봅니다.

MDN이 디바운스를 설명하며 "waits indefinitely", 즉 호출이 멈출 때까지 무기한 기다린다고 쓴 부분이 핵심입니다. 디바운스는 **최종 상태**에만 관심이 있고, 스로틀은 **진행 중인 상태**를 일정한 빈도로 반영하는 데 관심이 있습니다. 그래서 고르는 기준도 "얼마나 자주 불리나"가 아니라 "사용자가 중간 과정을 봐야 하나"입니다.

| 질문 | 디바운스 | 스로틀 |
|---|---|---|
| 중간 결과가 화면에 보여야 하나 | 아니오, 마지막 값만 필요 | 예, 움직이는 동안에도 반영 |
| 대표 장면 | 검색 자동완성, 입력값 검증, 창 크기 조정 후 레이아웃 재계산, 자동 저장 | 스크롤 위치에 따른 UI, 드래그 중 좌표 반영, 진행률 표시 |
| 입력이 끝없이 이어지면 | 실행이 계속 미뤄진다 (maxWait로 상한을 둘 수 있다) | 간격마다 계속 실행된다 |
| 잘못 골랐을 때 증상 | 화면이 멈춘 것처럼 보인다 | 완성되지 않은 값으로 작업한다 |

마지막 줄이 실무에서 가장 쓸모 있습니다. 코드를 보지 않아도 증상만으로 어느 쪽을 잘못 골랐는지 거꾸로 추적할 수 있습니다. "스크롤하는 동안 반응이 없다가 멈추면 한꺼번에 바뀐다"는 제보가 오면 스로틀 자리에 디바운스가 들어간 경우가 많습니다.

## 디바운스 직접 구현하기, leading과 trailing이 바꾸는 것

라이브러리를 쓰더라도 한 번은 직접 짜 보는 게 좋습니다. 옵션 이름이 무엇을 뜻하는지 몸으로 알게 되기 때문입니다. 아래 코드는 leading, trailing 옵션과 cancel 메서드를 가진 최소한의 디바운스입니다. Node.js에서 assert로 실행 시점을 확인한 코드입니다.

```js
function debounce(fn, wait, { leading = false, trailing = true } = {}) {
  let timer = null;
  let lastArgs = null;
  let lastThis = null;

  function debounced(...args) {
    const isFirstInBatch = timer === null;
    lastArgs = args;
    lastThis = this;

    if (isFirstInBatch && leading) {
      fn.apply(lastThis, lastArgs);
      lastArgs = null; // 앞에서 실행한 호출을 뒤에서 한 번 더 실행하지 않는다
    }

    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (trailing && lastArgs) fn.apply(lastThis, lastArgs);
      lastArgs = null;
    }, wait);
  }

  debounced.cancel = () => {
    clearTimeout(timer);
    timer = null;
    lastArgs = null;
  };

  return debounced;
}
```

MDN 용어집은 한 묶음(batch)의 첫 호출을 **leading edge**, 마지막 호출 뒤 대기 시간이 지난 시점을 **trailing edge**라고 부릅니다. 옵션은 결국 "그 묶음에서 어느 끝에서 실행하느냐"를 고르는 스위치입니다.

- `trailing: true` (기본값): 묶음이 끝난 뒤 마지막 인자로 한 번 실행합니다. 검색 자동완성처럼 최종 입력값이 필요한 곳의 기본 선택입니다.
- `leading: true, trailing: false`: 첫 호출에서 즉시 실행하고 묶음 안의 나머지는 버립니다. 결제 버튼이나 메일 발송 버튼을 연타하는 상황에 맞습니다. Lodash 문서의 예시도 `sendMail`을 이 조합으로 감쌉니다.
- 둘 다 `true`: 첫 호출에서 바로 반응하고, 묶음 안에서 호출이 더 있었다면 끝에서 한 번 더 실행합니다. Lodash 문서는 이때 대기 시간 동안 두 번 이상 호출된 경우에만 trailing 실행이 일어난다고 적어 둡니다. 위 코드에서 leading 실행 뒤에 `lastArgs`를 비우는 줄이 같은 동작을 만듭니다. 이 줄이 없으면 한 번만 클릭해도 함수가 두 번 실행됩니다. 다만 MDN 설명처럼 양쪽 끝을 모두 쓰는 구현은 보통 trailing 실행 직후의 leading 실행까지 막는데, 위 코드는 최소 구현이라 그 보호는 넣지 않았습니다.

라이브러리를 그대로 쓴다면 Lodash `_.debounce`의 `maxWait` 옵션도 알아 두면 좋습니다. 디바운스가 함수를 미룰 수 있는 최대 시간을 정하는 값입니다. 입력이 끊기지 않는 스트림 메시지를 1초마다는 꼭 처리하고 싶을 때처럼, 디바운스의 "무기한 대기"에 상한을 거는 용도입니다. 디바운스와 스로틀의 중간쯤 되는 동작이라고 보면 됩니다. 그리고 Lodash의 디바운스 함수에는 `cancel` 외에 `flush`도 있어서, 엔터 키를 눌렀을 때처럼 대기 중인 실행을 즉시 끝내고 싶은 경우에 씁니다.

대기 시간 숫자에는 정답이 없습니다. 다만 기준은 있습니다. 자동완성이라면 사용자가 "멈칫"하는 순간과 비슷한 길이여야 하고, 서버가 감당할 요청 수와도 맞아야 합니다. 나는 보통 300ms 전후에서 시작하고, 실제 사용자의 입력 간격과 서버 로그를 보고 조정하는 쪽을 택합니다. 처음부터 숫자를 확정하기보다 상수 하나로 빼 두고 바꾸기 쉽게 만드는 게 더 중요합니다.

## 스로틀 직접 구현하기, 마지막 값을 버리면 생기는 일

스로틀도 같은 방식으로 짜 봅니다. 기본값은 Lodash `_.throttle`과 똑같이 leading과 trailing 모두 `true`입니다.

```js
function throttle(fn, wait, { leading = true, trailing = true } = {}) {
  let timer = null;
  let pendingArgs = null;
  let pendingThis = null;

  function startCooldown() {
    timer = setTimeout(() => {
      if (trailing && pendingArgs) {
        fn.apply(pendingThis, pendingArgs);
        pendingArgs = null;
        startCooldown(); // 뒤쪽 실행도 한 번의 실행이므로 다시 wait만큼 쉰다
      } else {
        timer = null;
      }
    }, wait);
  }

  function throttled(...args) {
    if (timer === null) {
      if (leading) {
        fn.apply(this, args);
      } else {
        pendingArgs = args;
        pendingThis = this;
      }
      startCooldown();
      return;
    }
    pendingArgs = args;
    pendingThis = this;
  }

  throttled.cancel = () => {
    clearTimeout(timer);
    timer = null;
    pendingArgs = null;
  };

  return throttled;
}
```

10ms마다 25번 호출하고 대기 시간을 100ms로 잡아 돌려 보면, 함수는 첫 호출(0번)에서 바로 한 번, 쉬는 시간이 끝날 때마다 그때까지의 마지막 인자로 한 번씩, 그리고 마지막 호출(24번)로 끝에서 한 번 실행됩니다. 실행 횟수는 4번 안팎으로 떨어지는데, **마지막 값은 반드시 반영된다**는 점이 중요합니다.

trailing을 끄면 이 마지막 값이 사라집니다. 스크롤을 빠르게 내리다 멈췄는데 마지막 실행이 멈추기 직전 위치를 기준으로 끝나 버리면, 헤더가 반쯤 접힌 상태로 남거나 "맨 위로" 버튼이 나타나지 않는 식의 어긋남이 생깁니다. 반대로 Lodash 문서의 `renewToken` 예시처럼 "5분에 한 번 이상은 하지 마라"가 목적인 경우는 trailing을 끄는 게 맞습니다. 이때 관심사는 최종 상태가 아니라 실행 횟수 자체이기 때문입니다.

정리하면 스로틀의 trailing은 "화면이 결국 정확한 상태에 도착해야 하나"를 묻는 옵션입니다. UI 동기화라면 켜고, 비용이 드는 작업의 빈도 제한이라면 끄는 쪽이 대체로 맞습니다.

## 검색 자동완성: 디바운스에 요청 취소까지 붙여야 끝난다

![검색창에 입력하는 사람과 잠시 기다리는 모래시계 일러스트](/images/tistory/debounce-throttle-javascript/2.jpg)

*일러스트: 입력이 멈출 때까지 기다렸다가 요청을 보내는 자동완성*

자동완성은 디바운스의 교과서 같은 장면입니다. MDN 용어집도 디바운스의 대표 사례로 사용자 입력을 들면서, 타이핑하는 동안에는 다른 작업을 하지 않다가 입력이 멈추면 필터링이나 제안 같은 처리를 시작한다고 설명합니다.

그런데 디바운스만으로는 부족합니다. 디바운스는 **보내는 요청 수**를 줄일 뿐, 이미 보낸 요청이 **도착하는 순서**는 보장하지 못합니다. 사용자가 "자바"에서 잠시 멈췄다가 "자바스크립트"까지 치면 요청은 두 번 나가고, 먼저 보낸 "자바" 응답이 늦게 도착하면 화면에는 엉뚱한 결과가 남습니다. 이 레이스 컨디션은 [AbortController로 fetch 요청 취소와 타임아웃 다루기](/posts/abortcontroller-fetch-timeout-cancel-patterns/)에서 자세히 다뤘으니, 여기서는 디바운스와 붙이는 모양만 보겠습니다.

```js
const input = document.querySelector('#search');
let controller = null;

async function fetchSuggestions(keyword) {
  controller?.abort(); // 이전 요청은 응답을 기다리지 않고 끊는다
  controller = new AbortController();

  try {
    const res = await fetch(`/api/suggest?q=${encodeURIComponent(keyword)}`, {
      signal: controller.signal,
    });
    renderSuggestions(await res.json());
  } catch (err) {
    if (err.name !== 'AbortError') throw err; // 취소는 에러가 아니다
  }
}

const onInput = debounce((event) => {
  const keyword = event.target.value.trim();
  if (keyword.length < 2) return; // 한 글자 검색은 보내지 않는다
  fetchSuggestions(keyword);
}, 300);

input.addEventListener('input', onInput);
```

역할이 분명하게 나뉩니다. 디바운스가 요청 수를 줄이고, AbortController가 순서를 지킵니다. MDN은 `AbortController.abort()`가 완료되기 전의 비동기 작업을 중단하며 fetch 요청과 응답 본문 소비, 스트림까지 멈출 수 있다고 설명합니다. 둘 중 하나만 있으면 각각 다른 구멍이 남습니다.

자동완성에서 놓치기 쉬운 부분이 두 가지 더 있습니다.

첫 번째는 **엔터 키**입니다. 사용자가 다 치고 바로 엔터를 누르면 디바운스 대기 시간이 끝나기 전에 검색 페이지로 넘어가야 합니다. 이때 대기 중인 자동완성 실행은 `cancel()`로 지우고, 진행 중인 요청도 abort하는 게 깔끔합니다. 그대로 두면 이미 이동한 화면 위에 뒤늦게 제안 목록이 뜰 수 있습니다.

두 번째는 **느린 응답**입니다. 디바운스 300ms에 서버 응답이 1초씩 걸리면 사용자는 체감상 1.3초를 기다립니다. 디바운스 값을 줄이는 것보다 서버 쪽 응답을 줄이거나, 응답이 없을 때의 상한을 거는 쪽이 효과가 큽니다. 타임아웃과 재시도 기준은 [fetch 타임아웃·재시도 체크리스트](/posts/fetch-timeout-retry-checklist/)에 정리해 두었습니다.

## 스크롤: 스로틀, 그리고 requestAnimationFrame에 대한 오해

![스마트폰을 스크롤하는 사람과 일정 간격의 표시가 있는 긴 화면 일러스트](/images/tistory/debounce-throttle-javascript/3.jpg)

*일러스트: 스크롤하는 동안 일정한 간격으로만 상태를 갱신하는 스로틀*

스크롤은 스로틀의 대표 장면입니다. MDN 용어집은 scroll 이벤트가 스크롤한 픽셀마다 발생할 수 있어서, 핸들러가 무거우면 뒤따르는 호출이 제때 실행되지 못하고 화면이 버벅인다고 설명합니다. 그리고 스로틀을 걸면 그 효과는 스크롤하는 동안에도 계속 반영되지만 필요 이상 자주 실행되지는 않는다고 덧붙입니다. 사용자가 중간 과정을 봐야 하는 장면이라는 뜻입니다.

```js
const header = document.querySelector('.site-header');

const onScroll = throttle(() => {
  header.classList.toggle('is-compact', window.scrollY > 80);
}, 100);

window.addEventListener('scroll', onScroll, { passive: true });
```

`passive: true`는 이 핸들러가 `preventDefault()`를 부르지 않는다는 약속입니다. MDN에 따르면 이 옵션의 기본값은 `false`지만, `wheel`·`touchstart`·`touchmove` 같은 일부 이벤트를 `window`나 `document`에 붙일 때는 기본값이 `true`가 됩니다. 스크롤을 막을 일이 없는 핸들러라면 명시해 두는 편이 읽는 사람에게도 분명합니다.

여기서 자주 보이는 코드가 하나 있습니다. 스크롤 핸들러를 `requestAnimationFrame`으로 감싸서 "프레임당 한 번으로 스로틀했다"고 하는 패턴입니다. MDN의 scroll 이벤트 문서는 이 방식에 대해 꽤 단호합니다. 애니메이션 프레임 콜백은 스크롤 이벤트 핸들러와 같은 빈도로 실행되기 때문에, rAF로 스크롤 핸들러를 스로틀하는 것은 쓸모가 없고 `setTimeout` 등으로 시간 간격을 직접 재야 한다고 적어 두었습니다.

그렇다고 rAF가 쓸모없다는 말은 아닙니다. MDN 설명대로 rAF는 다음 화면을 그리기 직전에 콜백을 부르는 장치이고, 호출 빈도는 보통 디스플레이 주사율을 따라갑니다. 즉 rAF의 역할은 **실행 횟수 줄이기가 아니라 화면 갱신 시점 맞추기**입니다. 요소를 스크롤에 맞춰 움직이는 시각 효과처럼 매 프레임 그려야 하는 작업은 rAF에 맡기고, 서버 요청이나 무거운 계산처럼 횟수 자체를 줄여야 하는 작업은 시간 기반 스로틀에 맡기는 식으로 나눠 생각하면 헷갈리지 않습니다. 같은 MDN 문서는 rAF가 대부분의 브라우저에서 백그라운드 탭일 때 멈춘다는 점도 짚습니다. 탭을 옮겨도 계속 돌아야 하는 로직을 rAF에 얹으면 안 되는 이유입니다.

스크롤에는 아예 스로틀이 필요 없는 경우도 있습니다.

- **스크롤이 끝난 뒤 한 번만 필요한 작업**: 스크롤 위치 저장이나 "어디까지 읽었는지" 기록이 그렇습니다. 예전에는 scroll 이벤트에 디바운스를 걸어 흉내 냈지만, 지금은 `scrollend` 이벤트가 있습니다. MDN은 이 이벤트를 스크롤 위치에 남은 업데이트가 없고 사용자의 제스처까지 끝났을 때 발생한다고 설명합니다. 다만 MDN 표기로 Baseline 2025, 새로 지원이 퍼진 단계라 지원하지 않는 브라우저용 대체 경로를 같이 두는 게 안전합니다.
- **요소가 화면에 들어왔는지 판단하는 작업**: 무한 스크롤의 "다음 페이지 불러오기"나 지연 로딩이 그렇습니다. MDN scroll 이벤트 문서는 이런 경우 임계값 기반으로 감지하는 `IntersectionObserver`를 대안으로 제시합니다. 스크롤 위치를 직접 계산하지 않아도 되니 스로틀 값 고민도 사라집니다.

```js
// 스크롤이 멈춘 뒤 위치를 한 번만 저장한다
document.addEventListener('scrollend', () => {
  sessionStorage.setItem('scrollY', String(window.scrollY));
});
```

## React에서 디바운스가 조용히 깨지는 이유

React 컴포넌트 안에서 디바운스를 쓰면 처음 한 번은 거의 반드시 깨집니다. 에러가 나지 않고 "디바운스가 안 먹는" 형태로 깨지기 때문에 원인 찾기가 번거롭습니다. 흔한 실수는 이렇게 생겼습니다.

```jsx
function SearchBox() {
  const [query, setQuery] = useState('');
  // 렌더링될 때마다 새 디바운스 함수와 새 타이머가 생긴다
  const search = debounce((q) => fetchSuggestions(q), 300);

  return (
    <input
      value={query}
      onChange={(e) => {
        setQuery(e.target.value);
        search(e.target.value);
      }}
    />
  );
}
```

`setQuery`가 다시 렌더링을 일으키고, 렌더링마다 `debounce`가 새로 호출됩니다. 키를 누를 때마다 서로 다른 디바운스 함수가 하나씩 생기고, 각자 자기 타이머를 하나씩 가집니다. 결과적으로 300ms 뒤에 키 입력 횟수만큼 요청이 그대로 나갑니다. 디바운스는 **같은 함수 인스턴스가 여러 번 불려야** 의미가 있는데, 그 전제가 무너진 겁니다.

고치는 방향은 세 가지입니다. 디바운스 함수를 렌더링 사이에 하나로 유지하고, 그 안에서 부르는 콜백은 항상 최신 값을 보게 하고, 컴포넌트가 사라질 때 대기 중인 실행을 지우는 것입니다. 이걸 훅 하나로 묶으면 다음과 같습니다.

```jsx
import { useEffect, useMemo, useRef } from 'react';

function useDebouncedCallback(callback, wait) {
  const callbackRef = useRef(callback);

  // 최신 콜백은 렌더링 중이 아니라 Effect에서 갱신한다
  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  const debounced = useMemo(
    () => debounce((...args) => callbackRef.current(...args), wait),
    [wait]
  );

  // 언마운트되거나 wait가 바뀌면 대기 중인 실행을 지운다
  useEffect(() => () => debounced.cancel(), [debounced]);

  return debounced;
}
```

몇 가지 판단을 덧붙이면 이렇습니다.

- 콜백을 `useRef`에 담는 이유는 **오래된 클로저** 때문입니다. 디바운스 함수를 한 번만 만들면 그 안의 콜백은 처음 렌더링 시점의 state를 계속 붙잡고 있습니다. ref를 거치면 디바운스 인스턴스는 그대로 두고 실행 시점에만 최신 콜백을 꺼내 쓸 수 있습니다. React 문서는 렌더링 중에 `ref.current`를 읽거나 쓰지 말라고 안내하므로, 갱신은 Effect 안에서 합니다.
- **클린업의 `cancel()`** 이 빠지면 컴포넌트가 사라진 뒤에도 타이머가 살아서 요청을 보냅니다. 개발 모드의 Strict Mode는 Effect를 한 번 더 설정·정리해 보는데, 이런 누락을 일찍 드러내 주는 장치이기도 합니다.
- **입력 칸은 디바운스하지 않습니다.** `setQuery`까지 디바운스하면 글자가 늦게 찍혀서 입력 자체가 버벅입니다. 화면의 입력값은 바로 반영하고, 디바운스는 네트워크 요청처럼 비싼 작업에만 겁니다.

그리고 React에서는 디바운스를 쓰기 전에 한 번 물어볼 질문이 있습니다. **줄이려는 비용이 네트워크인가, 렌더링인가?** React 공식 문서의 `useDeferredValue` 설명에 이 차이가 잘 정리되어 있습니다. 디바운스와 스로틀은 정해진 지연 시간을 골라야 하고, 결국 렌더링이 키 입력을 막는 순간을 뒤로 미룰 뿐이라고 말합니다. 반면 `useDeferredValue`는 기기 성능에 맞춰 지연이 달라지고, 진행 중인 재렌더링을 새 키 입력이 오면 중단할 수 있다고 설명합니다. 같은 문서는 최적화하려는 작업이 렌더링 중에 일어나는 게 아니라면 디바운스와 스로틀이 여전히 쓸모 있고, 네트워크 요청 수를 줄이는 데 쓸 수 있다고도 적어 둡니다.

정리하면 긴 목록을 필터링하느라 입력이 버벅인다면 `useDeferredValue`를 먼저 보고, 서버로 나가는 요청을 줄이고 싶다면 디바운스를 씁니다. 두 가지를 함께 써도 됩니다. 렌더링 문제를 디바운스로 덮으면 숫자 하나를 기기마다 다르게 체감하게 됩니다.

## 이벤트별 고르는 기준표

![오래된 요청은 멈추고 최신 요청만 서버에 도착하는 종이비행기 일러스트](/images/tistory/debounce-throttle-javascript/4.jpg)

*일러스트: 디바운스로 횟수를 줄이고, 지난 요청은 취소해 최신 요청만 남기는 흐름*

지금까지 내용을 장면별로 모으면 아래 표가 됩니다. 처음 고를 때 쓰는 출발점이고, 대기 시간 숫자는 서비스 상황에 맞춰 조정하는 값입니다.

| 장면 | 먼저 고를 것 | 옵션·조합 | 피할 것 |
|---|---|---|---|
| 검색 자동완성 | 디바운스 | trailing, 300ms 전후 + AbortController | 스로틀(미완성 검색어 요청) |
| 입력값 서버 검증 (아이디 중복 등) | 디바운스 | trailing + 이전 요청 취소 | 키마다 요청 |
| 결제·전송 버튼 연타 | 디바운스 | leading: true, trailing: false | trailing만 (첫 클릭이 늦게 반응) |
| 창 크기 조정 후 레이아웃 재계산 | 디바운스 | trailing | 매 resize마다 계산 |
| 스크롤에 따른 헤더·버튼 표시 | 스로틀 | leading + trailing, passive 리스너 | 디바운스(멈출 때까지 반응 없음) |
| 스크롤 위치 저장 | scrollend | 미지원 환경은 디바운스로 대체 | 스크롤마다 저장 |
| 무한 스크롤·지연 로딩 | IntersectionObserver | 임계값 설정 | 스크롤 좌표 직접 계산 |
| 스크롤 연동 시각 효과 | requestAnimationFrame | 프레임마다 그리기 | rAF를 횟수 줄이기 용도로 쓰기 |
| 토큰 갱신 같은 빈도 제한 | 스로틀 | trailing: false | 디바운스(계속 미뤄짐) |
| React 긴 목록 필터 | useDeferredValue | 네트워크 요청엔 디바운스 병행 | 입력 state 자체를 디바운스 |

표를 다시 보면 결국 질문은 두 개로 줄어듭니다. 사용자가 **중간 과정을 봐야 하는가**, 그리고 줄이려는 비용이 **횟수인가 화면 갱신인가**. 이 두 질문에 답하면 디바운스, 스로틀, rAF, 브라우저 기본 이벤트 중 어디로 갈지 대부분 정해집니다.

디바운스와 스로틀은 몇 줄짜리 함수라서 오히려 깊게 생각하지 않고 붙이게 됩니다. 그런데 이 몇 줄이 사용자가 느끼는 "반응이 빠르다, 느리다"를 거의 그대로 결정합니다. 다음에 `debounce(` 를 입력하기 직전에, 이 화면을 보는 사람이 지금 무엇을 기다리고 있는지 한 번만 떠올려 보시면 좋겠습니다.

## 참고한 문서

- [MDN — Debounce (Glossary)](https://developer.mozilla.org/en-US/docs/Glossary/Debounce)
- [MDN — Throttle (Glossary)](https://developer.mozilla.org/en-US/docs/Glossary/Throttle)
- [MDN — Document: scroll event](https://developer.mozilla.org/en-US/docs/Web/API/Document/scroll_event)
- [MDN — Element: scrollend event](https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollend_event)
- [MDN — Window: requestAnimationFrame() method](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
- [MDN — EventTarget: addEventListener() method](https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener)
- [MDN — Intersection Observer API](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)
- [MDN — AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController)
- [Lodash Documentation — _.debounce, _.throttle](https://lodash.com/docs/4.18.1)
- [React — useDeferredValue](https://react.dev/reference/react/useDeferredValue)
- [React — useEffect](https://react.dev/reference/react/useEffect)
- [React — useRef](https://react.dev/reference/react/useRef)
