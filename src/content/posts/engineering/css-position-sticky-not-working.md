---
title: "CSS position sticky 안 될 때, 조상 overflow부터 표 머리글까지 원인 찾는 순서"
slug: "css-position-sticky-not-working"
author: "감성개발자"
date: "2026-12-27"
summary: "CSS position sticky가 안 붙을 때 증상으로 원인을 좁히는 방법입니다. top 누락, 조상의 overflow, 짧은 부모, flex·grid 늘어남을 재현 페이지로 확인했고, 조상을 훑는 콘솔 스크립트와 크롬 156부터 바뀐 overflow: auto clip으로 가로 스크롤 표 머리글을 고정하는 코드까지 담았습니다."
oneLineSummary: "sticky가 안 붙으면 그 요소가 아니라 조상을 봅니다. 자르기만 할 자리의 overflow: hidden은 clip으로 바꾸면 됩니다."
tags: ["CSS", "HTML", "프론트엔드", "디버깅", "개발팁"]
status: "published"
---

헤더에 `position: sticky`와 `top: 0`을 적고 저장합니다. 새로고침하고 스크롤을 내리면 헤더가 본문과 함께 위로 사라집니다. 콘솔은 조용하고, 개발자 도구를 열어 봐도 두 줄 모두 취소선 없이 멀쩡히 적용돼 있습니다. CSS position sticky가 안 될 때 답답한 대목입니다. 문법이 틀린 게 아니라서 브라우저가 알려 줄 게 없습니다.

이럴 땐 대개 조상 요소에 원인이 있습니다. 헤더 코드만 들여다보면 답이 안 나오고, 급한 마음에 `position: fixed`로 바꾸면 이번에는 본문이 헤더 밑으로 말려 들어갑니다. 저는 먼저 스크롤할 때 어떻게 움직이는지 봅니다. 증상으로 원인을 좁히고 나면 짧은 스크립트로 문제를 일으킨 조상을 찾아 원인에 맞게 고칠 수 있습니다. 가로 스크롤 표의 머리글은 2026년 10월 크롬 156부터 CSS만으로도 고정할 수 있게 됐습니다.

아래 결과는 재현용 HTML 페이지를 30개 넘게 만들어 2026년 12월 27일에 크롬 159와 크롬 149(테스트용 빌드)에서 각각 돌려 확인했습니다. 사파리와 파이어폭스에서는 직접 돌려 보지 못했으니, 그 부분은 문서에 적힌 내용만 옮겼습니다.

![스크롤할 때 고정되는 헤더와 위로 사라지는 헤더를 비교하며 고민하는 개발자 일러스트](/images/tistory/css-position-sticky-not-working/1.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 핀으로 고정된 머리띠와 고정되지 않고 위로 날아가는 머리띠를 보며 고개를 갸웃하는 개발자</p>

## position sticky 안 될 때, 증상으로 먼저 좁히기

같은 "안 붙는다"라도 모양이 조금씩 다릅니다. 스크롤을 천천히 내리면서 표에서 내 화면과 비슷한 증상을 찾아봅니다.

| 보이는 증상 | 먼저 의심할 것 |
|---|---|
| 처음부터 전혀 안 붙고 그냥 밀려 올라간다 | `top` 누락, 조상의 `overflow` |
| 잠깐 붙어 있다가 어느 지점부터 밀려 올라간다 | 부모(담고 있는 상자)가 거기서 끝남 |
| 사이드바만 안 붙는다 | flex·grid가 사이드바를 본문 높이만큼 늘림 |
| 표 머리글만 안 붙는다 | 표를 감싼 가로 스크롤 `div` |
| 붙긴 하는데 다른 요소에 가려진다 | `z-index`와 쌓임 맥락 |
| 모바일에서만 안 붙는다 | 미디어 쿼리 안에서 조상에 건 `overflow-x: hidden` |

sticky가 동작할 때 보는 상자는 두 개입니다. **어디에 붙을지**는 가장 가까운 스크롤 컨테이너를 보고 정합니다. **어디까지 따라갈지**는 자기를 담은 상자에 달려 있고, 보통은 바로 위 부모입니다. CSS 명세는 붙은 요소가 자기를 담은 블록 안에 머무는 한도에서만 밀려난다고 적어 둡니다. 첫 번째 상자를 잘못 잡으면 아예 안 붙고, 두 번째 상자가 짧으면 붙다가 맙니다.

## 조상을 훑어 범인을 찾는 스크립트

조상을 하나씩 클릭하며 Computed 탭을 보는 방법은 확실하지만, 컴포넌트가 깊게 중첩된 화면에서는 금방 지칩니다. 아래 함수를 개발자 도구 콘솔에 붙여 넣고, Elements 패널에서 안 붙는 요소를 고른 뒤 `findStickyBlockers($0)`을 실행합니다. `$0`은 지금 선택한 요소를 가리킵니다.

```js
function findStickyBlockers(el) {
  const issues = [];
  const cs = getComputedStyle(el);

  if (cs.position !== 'sticky') issues.push(['position 값', cs.position, el]);
  if (cs.top === 'auto' && cs.bottom === 'auto') issues.push(['top·bottom 없음', 'auto', el]);

  // 표 안의 요소는 table, 나머지는 display: contents를 건너뛴 부모가 이동 범위
  let box = el.closest('thead, tbody, tfoot, tr, th, td') === el ? el.closest('table') : el.parentElement;
  while (getComputedStyle(box).display === 'contents') box = box.parentElement;
  if (box.clientHeight - el.offsetHeight < 1) issues.push(['움직일 공간 없음', box.clientHeight + 'px', box]);

  // body의 overflow는 html이 visible일 때 화면(뷰포트)으로 넘어간다
  const root = document.documentElement;
  const bodyIsViewport = getComputedStyle(root).overflowY === 'visible';
  for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
    if (p === document.body && bodyIsViewport) break;
    const { overflowX, overflowY } = getComputedStyle(p);
    if (/auto|scroll|hidden/.test(overflowY)) {
      issues.push(['세로 기준 상자', overflowX + ' / ' + overflowY, p]);
      break;
    }
  }
  console.table(issues.map(([why, value, node]) => ({ why, value, node: node.tagName + '.' + node.className })));
  return issues;
}
```

어느 요소를 손봐야 할지는 결과의 `node` 열을 보면 됩니다. '세로 기준 상자'에 나온 조상 안에서 실제로 세로 스크롤이 일어난다면 정상입니다. 스크롤바도 없고 스크롤시킬 생각도 없던 상자가 나왔다면 그게 범인입니다.

예를 들어 `움직일 공간 없음`에 `3000px`이 찍히고 `node`가 레이아웃용 `div`라면, sticky를 건 요소가 부모와 똑같이 3,000px로 늘어나 있다는 뜻입니다. 아래 원인 4에 해당합니다. `세로 기준 상자`에 `hidden / auto`가 나왔다면 누군가 `overflow-x: hidden`만 적은 상자입니다. 값을 보면 어느 항목으로 가야 할지 대강 정해집니다.

이 스크립트는 세로 방향만 봅니다. `left`나 `right`로 붙이는 가로 고정 열은 잡지 못합니다. 움직일 공간이 조금은 있지만 모자란 경우도 놓칩니다. 결과가 빈 배열인데도 이상하다면 아래 부모 높이 항목을 직접 봐야 합니다.

![중첩된 상자들 사이에서 문제의 조상 요소를 돋보기로 찾는 개발자 일러스트](/images/tistory/css-position-sticky-not-working/4.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 겹겹이 쌓인 상자를 사다리로 오르며 문제의 상자를 돋보기로 찾는 모습</p>

## 원인 1. top 값이 없다

가장 싱겁지만 빠뜨리기 쉬운 원인입니다. 세로로 붙이려면 `top`이나 `bottom` 가운데 하나는 `auto`가 아니어야 합니다. 둘 다 비어 있으면 그 방향에서는 `relative`처럼 동작한다고 MDN도 적어 두었습니다. 500px를 스크롤해 보니 `top: 0`이 있는 요소는 화면 위쪽 0px에 남았고, 없는 요소는 -500px까지 그대로 올라갔습니다.

유틸리티 클래스를 쓰는 프로젝트라면 `sticky`만 넣고 `top-0`을 빼먹은 건 아닌지 봅니다. 고정 헤더가 이미 있는 화면에서는 `top: 0`으로 붙인 사이드바가 헤더 밑에 숨어 안 붙은 것처럼 보이기도 합니다. 이때는 헤더 높이만큼 `top`을 내립니다.

화면 아래에 붙이는 `bottom: 0`은 놓는 위치도 따져야 합니다. `top`은 요소를 아래로만 밀고 `bottom`은 위로만 당깁니다. 그래서 하단 저장 버튼은 긴 폼의 맨 끝에 두어야 스크롤하는 내내 화면 아래에 떠 있습니다. 같은 버튼을 폼의 맨 앞에 두고 재현해 보니 본문을 지나치는 동안 따라오지 않고 그대로 위로 사라졌습니다.

## 원인 2. 조상 중 하나에 overflow가 걸려 있다

실무에서 제가 가장 먼저 의심하는 부분입니다. `overflow`가 `hidden`, `auto`, `scroll`인 조상이 있으면 그 상자가 스크롤 컨테이너가 됩니다. 안쪽의 sticky는 그 상자에 붙으려 하는데, 정작 상자가 스크롤되지 않으면 붙을 일이 없습니다. 둥근 모서리 밖으로 삐져나온 이미지를 자르거나 float를 정리하려고 넣어 둔 `overflow: hidden` 한 줄이 한참 아래쪽의 헤더를 망가뜨리는 셈입니다.

![큰 창 안의 작은 창 윗변에만 붙어 있는 막대로 overflow 조상을 표현한 일러스트](/images/tistory/css-position-sticky-not-working/2.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 바깥 창이 스크롤돼도 안쪽 창의 윗변에만 붙어 있는 막대</p>

한 방향만 막아도 문제가 생길 수 있습니다. `overflow-x: hidden`만 적어도 브라우저가 계산한 `overflow-y`는 `visible`에서 `auto`로 바뀝니다. 한쪽 축에 스크롤 가능한 값이 들어가면 반대쪽 `visible`은 `auto`로 계산된다는 규칙이 명세에 있습니다. 가로 넘침만 막으려던 코드가 세로 고정까지 깨는 이유입니다.

값을 바꿔 가며 직접 돌려 봤습니다. 감싸는 `div`에 값을 하나씩 넣고 페이지를 500px 내렸습니다. 그때 `top: 0`인 요소가 화면 위에서 몇 px에 있는지 쟀습니다. 0이면 붙은 것이고 -500이면 그냥 밀려 올라간 것입니다.

| 감싼 상자의 값 | 크롬 149 | 크롬 159 |
|---|---|---|
| `overflow: hidden` | -500 | -500 |
| `overflow-x: hidden` | -500 | -500 |
| `overflow-x: auto` | -500 | -500 |
| `overflow: clip` | 0 | 0 |
| `overflow-x: clip` | 0 | 0 |
| `overflow: auto clip` | -500 | **0** |

넘친 부분을 자르기만 하면 되는 자리에는 `clip`을 씁니다. `hidden`과 똑같이 잘라 내지만 스크롤 컨테이너를 만들지 않습니다.

```css
.page-wrapper {
  overflow-x: hidden; /* clip을 모르는 브라우저용 */
  overflow-x: clip;   /* 자르기만 하고 스크롤 컨테이너는 만들지 않음 */
}
```

바꾸기 전에 확인할 것이 두 가지 있습니다. `clip`은 새 서식 맥락을 만들지 않으니, float를 감싸려고 `hidden`을 썼던 자리라면 `display: flow-root`를 함께 적습니다. 또 잘려 나간 영역에 버튼이나 입력창이 있으면 키보드 포커스는 가는데 화면에는 끝내 나타나지 않습니다. 장식용 요소가 넘치는 자리에만 쓰는 편이 안전합니다.

### html과 body에 둘 다 건 경우

모바일에서 화면이 옆으로 흔들리는 걸 막으려고 전역 스타일에 `html, body { overflow-x: hidden; }`을 넣는 경우도 자주 봅니다. `body`에만 걸었을 때는 그 값이 화면 전체로 넘어가서 sticky가 멀쩡히 붙었습니다. `html`과 `body` 양쪽에 걸자 `body`가 별도의 스크롤 컨테이너로 남았고, 같은 요소가 -500px까지 밀려 올라갔습니다. 이 한 줄 때문에 사이트의 모든 sticky가 한꺼번에 죽을 수 있습니다. 둘 다 `overflow-x: clip`으로 바꾸니 다시 붙었습니다. 물론 더 나은 해결은 애초에 화면 밖으로 넘치는 요소를 찾아 고치는 것입니다.

## 원인 3. 부모가 너무 짧다

컴포넌트를 나누다 보면 이런 구조가 자연스럽게 나옵니다.

```html
<header class="site-header">
  <nav class="gnb">메뉴</nav>  <!-- 여기에 position: sticky -->
</header>
<main>아주 긴 본문</main>
```

`.gnb`는 `.site-header` 안에서만 움직일 수 있습니다. 두 상자 높이가 같으니 움직일 거리는 0입니다. 붙자마자 부모와 함께 화면 밖으로 나갑니다. 고치려면 sticky를 바깥쪽 `.site-header`로 옮깁니다. 바깥 태그가 레이아웃에 아무 역할을 하지 않는다면 `display: contents`를 줘서 상자를 없애는 방법도 통했습니다.

![짧은 부모와 긴 부모에서 sticky 요소가 움직일 수 있는 거리를 비교한 일러스트](/images/tistory/css-position-sticky-not-working/3.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 카드와 높이가 같은 짧은 틀에서는 움직일 수 없고, 긴 틀에서는 카드가 아래로 미끄러지는 모습</p>

붙어 있다가 사라지는 경우도 부모 높이를 보면 됩니다. `html, body { height: 100%; }`를 넣은 페이지에서 `body`의 바로 아래 자식인 헤더에 sticky를 걸어 봤습니다. 처음 500px까지는 잘 붙어 있었는데 1,500px까지 내리니 화면 밖으로 사라졌습니다. 본문이 아무리 길어도 `body` 상자는 화면 한 칸 높이에서 끝나기 때문입니다. `height: 100%`를 `min-height: 100%`로 바꾸면 `body`가 본문만큼 늘어납니다.

## 원인 4. flex·grid가 사이드바를 늘려 놓았다

본문 옆 목차나 필터를 고정하려다 막혔다면 이쪽일 가능성이 높습니다. flex와 grid의 자식은 따로 정하지 않으면 교차축 방향으로 늘어납니다. 본문 높이가 3,000px면 내용이 몇 줄뿐인 사이드바도 3,000px까지 늘어납니다. 원인 3과 마찬가지로 움직일 공간이 없습니다.

```css
.layout {
  display: grid;
  grid-template-columns: 240px 1fr;
  gap: 32px;
}

.sidebar {
  position: sticky;
  top: 80px;           /* 고정 헤더 높이만큼 */
  align-self: start;   /* 늘어나지 않고 내용 높이만 차지 */
  max-height: calc(100vh - 80px);
  overflow-y: auto;    /* 목차가 길면 안에서 스크롤 */
}
```

여기서는 `align-self: start` 한 줄이면 됩니다. 재현 페이지에서도 이 줄을 빼면 사이드바가 3,000px까지 늘어나서 안 붙었습니다. 다시 넣으니 바로 붙었습니다.

sticky를 `aside` 안쪽의 `div`에 걸었다면 `aside`는 길게 늘어나 있어야 합니다. 이 구조에서 부모에 `align-items: flex-start`를 주면 `aside`가 짧아져 멀쩡하던 고정이 풀립니다. 검색해서 찾은 `align-self` 한 줄을 붙였는데 더 나빠졌다면, sticky가 걸린 요소가 flex의 직계 자식인지부터 확인합니다.

위 코드의 `max-height`도 빼지 않는 편이 좋습니다. 목차가 화면보다 길면 위쪽만 붙은 채 아래쪽 항목은 본문을 끝까지 내려야 보입니다.

## 가로 스크롤 표의 머리글, 크롬 156부터 달라진 점

관리자 화면에서 열이 많은 표는 보통 `overflow-x: auto`인 `div`로 감쌉니다. 이때도 원인 2와 같은 문제가 생겨 머리글이 페이지 스크롤을 따라오지 않습니다. CSS 워킹그룹 저장소에 관련 이슈(#865)가 오래 열려 있었고, 그동안은 머리글을 복제해 자바스크립트로 스크롤을 맞추는 식으로 피해 갔습니다.

2026년에 규칙이 바뀌었습니다. 이제 sticky는 가로와 세로의 스크롤 컨테이너를 따로 찾습니다. `overflow: auto clip`처럼 한 축에서만 스크롤하고 다른 축은 잘라 내는 조합도 제대로 동작합니다. 크롬 156 릴리스 노트에 '단일 축 스크롤 컨테이너'라는 이름으로 올라 있습니다. 위 표에서 마지막 줄만 두 버전의 결과가 다른 것도 그 때문입니다.

`overflow-x: auto`만 적으면 최신 크롬에서도 여전히 안 붙습니다. 세로축을 `clip`으로 직접 적어야 합니다. 파이어폭스와 사파리는 크롬 개발자 관계팀의 브라뮈스가 2026년 9월 23일에 갱신한 글 기준으로 아직 지원하지 않습니다. 저라면 모든 브라우저에서 되는 방식을 기본으로 두고, 이 기능을 지원하는 브라우저에서만 표 상자의 높이 제한을 풉니다.

```css
/* 기본: 표 상자 안에서 가로·세로 모두 스크롤 */
.table-wrap {
  overflow: auto;
  max-height: 70vh;
}

.table-wrap thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #fff;  /* 없으면 아래 행이 비쳐 보임 */
}

/* 지원 브라우저: 머리글이 페이지 스크롤을 따라온다 */
@supports named-feature(single-axis-scroll-container) {
  .table-wrap {
    overflow: auto clip;
    max-height: none;
  }
}
```

기능 검사에 `@supports (overflow: auto clip)`을 쓰면 안 됩니다. 크롬 문서에 따르면 이 검사는 문법을 읽을 수 있는지만 볼 뿐, 실제 동작이 바뀌었는지는 알려 주지 않습니다. 재현 페이지에서 위 코드를 돌려 보니 크롬 149는 표 상자 안에서 머리글이 붙었고, 크롬 159는 페이지를 내릴 때 화면 맨 위에 붙었습니다.

첫 열까지 고정할 때는 겹치는 순서가 하나 더 필요합니다. 머리글과 첫 열이 만나는 왼쪽 위 칸은 두 방향으로 모두 붙어야 하고, 나머지 칸보다 위에 그려져야 합니다.

```css
.table-wrap tr > :first-child {
  position: sticky;
  left: 0;
  z-index: 1;
  background: #fff;
}

.table-wrap thead th { z-index: 2; }
.table-wrap thead tr > :first-child { z-index: 3; }
```

본문 첫 열이 1, 머리글이 2, 모서리 칸이 3입니다. 이 순서를 빼먹으면 가로로 밀 때 머리글 글자가 모서리 칸 위로 지나갑니다. 배경색도 칸마다 넣어야 합니다. 투명한 칸은 붙어 있어도 뒤의 글자가 비쳐서 고장 난 것처럼 보입니다.

한 가지 부작용도 알아 둡니다. flex나 grid의 자식에 `overflow`를 걸면 최소 크기가 0으로 풀려 좁은 화면에서도 줄어드는데, `clip`으로 바꾼 축에는 이 효과가 사라져 칸이 예상보다 커질 수 있습니다. 표 상자가 flex 자식이라면 바꾼 뒤 좁은 화면을 한 번 더 봅니다.

## 붙었는데도 이상해 보일 때

**다른 요소에 가려진다면** `z-index`를 봅니다. sticky 요소는 언제나 자기만의 쌓임 맥락을 만듭니다. 그 안의 드롭다운에 `z-index: 9999`를 줘도 바깥 요소와 겹칠 때는 헤더 자체의 순서가 기준입니다. 그래서 숫자는 sticky 요소에 적습니다.

**목차 링크를 눌렀는데 제목이 헤더 밑에 숨는다면** 스크롤 도착 지점을 내려 줍니다. `html { scroll-padding-top: 80px; }`처럼 헤더 높이만큼 비워 두면 됩니다.

**붙은 순간에만 그림자를 넣고 싶다면** 이제 스크롤 이벤트 없이도 됩니다. 크롬 133부터 들어온 `scroll-state` 컨테이너 쿼리가 붙은 상태를 알려 줍니다. 스타일은 컨테이너 자신이 아니라 안쪽 자식에 적용된다는 점만 조심합니다.

```css
.site-header {
  position: sticky;
  top: 0;
  container-type: scroll-state;
}

@container scroll-state(stuck: top) {
  .site-header > .inner {
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.15);
  }
}
```

MDN 호환성 표에서 파이어폭스와 사파리는 아직 미지원입니다. 그림자가 안 보일 뿐 고정은 그대로 되니 장식용으로는 써도 부담이 적습니다. 자바스크립트를 덜어 내는 다른 CSS 기능은 [요즘 CSS 정리 글](/posts/modern-css-replaces-javascript/)에, 그래도 스크롤 이벤트를 써야 한다면 [디바운스와 스로틀을 고르는 기준](/posts/debounce-throttle-javascript/)에 적어 두었습니다.

## 고친 뒤에는 숫자로 한 번 확인

눈으로 확인하면 화면 크기 하나만 보고 넘어가기 쉽습니다. sticky는 조상 하나만 바뀌어도 풀리니, 중요한 헤더라면 짧은 검사를 남겨 두는 방법이 있습니다. 스크롤한 뒤 요소의 위치가 `top`에 적은 값과 같은지만 보면 됩니다.

```js
function isStuck(el) {
  const top = parseFloat(getComputedStyle(el).top);
  return Math.abs(el.getBoundingClientRect().top - top) < 1;
}

window.scrollTo(0, 500);
console.log(isStuck(document.querySelector('.site-header')));
```

이 글의 재현 페이지도 같은 방식으로 위치를 쟀습니다. 화면 전체가 스크롤되는 페이지를 기준으로 한 코드라, 안쪽 상자가 스크롤되는 화면에서는 그 상자의 윗변을 빼고 비교해야 합니다. 확인할 때는 스크롤을 두 지점에서 멈춰 봅니다. 조금 내렸을 때만 보면 부모 높이가 모자라 뒤늦게 풀리는 경우를 놓칩니다. 모바일 너비에서도 한 번 더 돌립니다. 좁은 화면용 미디어 쿼리에만 숨어 있는 `overflow-x: hidden`은 데스크톱에서 아무리 스크롤해도 드러나지 않습니다.

## fixed로 바꾸기 전에

수정이 길어지면 `position: fixed`로 바꾸고 싶어집니다. 조상의 `overflow`에 붙잡히지 않으니 일단 붙습니다. 다만 헤더가 차지하던 자리가 사라져 본문에 헤더 높이만큼 여백을 직접 넣어야 합니다. 헤더가 두 줄이 되는 화면에서는 그 숫자도 다시 맞춰야 합니다. 조상에 `transform`이나 `filter`가 있으면 fixed도 그 조상을 기준으로 삼습니다. 화면 구석에 늘 떠 있는 상담 버튼처럼 흐름과 상관없는 요소라면 fixed가 맞습니다. 본문 흐름 안에 있다가 붙는 헤더, 목차, 표 머리글이라면 sticky를 살리는 쪽이 나중에 손이 덜 갑니다.

sticky가 까다로운 건 멀쩡해 보이는 코드도 다른 사람이 손댄 조상 요소의 영향을 받기 때문입니다. 저는 코드 리뷰에서 페이지 전체를 감싸는 상자에 `overflow: hidden`이 새로 들어오면 왜 넣었는지 물어보길 권합니다. 자르기만 하려던 거라면 `clip`으로 충분합니다. 단어 하나를 바꿔 두면 몇 달 뒤 누군가가 멀쩡한 헤더 코드를 붙들고 헤매는 일을 막을 수 있습니다.

## 참고한 문서

- [MDN — position](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/position)
- [MDN — overflow](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow)
- [MDN — Scroll container](https://developer.mozilla.org/en-US/docs/Glossary/Scroll_container)
- [MDN — align-self](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/align-self)
- [MDN — scroll-padding-top](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scroll-padding-top)
- [MDN — Using container scroll-state queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Conditional_rules/Container_scroll-state_queries)
- [CSS Positioned Layout Module Level 3 (편집자 초안)](https://drafts.csswg.org/css-position-3/)
- [CSS Overflow Module Level 3 (편집자 초안)](https://drafts.csswg.org/css-overflow-3/)
- [Chrome for Developers — 단일 축 스크롤 컨테이너 테스트 안내 (2026-09-04)](https://developer.chrome.com/blog/single-axis-scroll-containers-ready-for-testing)
- [Chrome Platform Status — Chrome 156 Release Notes](https://chromestatus.com/release-notes/156)
- [Bram.us — CSS position: sticky now sticks to the nearest scroller on a per axis basis](https://www.bram.us/2026/03/30/css-sticky-per-axis/)
- [CSSWG — Issue #865](https://github.com/w3c/csswg-drafts/issues/865)
- [CSSWG — Issue #13677](https://github.com/w3c/csswg-drafts/issues/13677)
