---
title: "GitHub Actions 셀프 호스티드 러너 비용, 서버 한 대 켜 두면 정말 싸질까 (호스티드와 손익 계산)"
slug: "github-actions-self-hosted-vs-hosted-runner-cost"
author: "감성개발자"
date: "2026-12-29"
summary: "GitHub Actions 셀프 호스티드 러너는 무료지만 서버와 관리 비용은 남습니다. 2026년 12월 요금표와 AWS 서울 리전 가격으로 손익분기를 구하고, 보안 조건과 옮기기 전에 줄일 수 있는 사용량, 팀 상황별 선택 기준까지 따져 봤습니다."
oneLineSummary: "하루 종일 켜 둔 서버 한 대는 근무 시간 작업만으로 본전을 뽑지 못합니다. 사용량 보고서부터 열어 보세요."
tags: ["GitHub", "CI/CD", "DevOps", "AWS", "자동화"]
status: "published"
---

"셀프 호스티드 러너는 공짜잖아요. 남는 서버에 올리면 CI 비용이 0원이 되는 거 아닌가요?" GitHub Actions 요금이 눈에 띄기 시작한 팀에서 한 번쯤 나오는 말입니다. 절반은 맞습니다. 2026년 12월 29일에 확인한 공식 문서에도 셀프 호스티드 러너는 GitHub Actions에서 무료로 쓸 수 있다고 적혀 있습니다. 바로 뒤에 붙은 문장이 나머지 절반입니다. 러너 장비를 유지하는 비용은 직접 책임져야 합니다.

그 비용이 얼마인지 GitHub 요금표와 AWS 서울 리전 가격으로 계산해 봤습니다. 서버 한 대를 하루 종일 켜 두는 방식은 생각보다 이기기 어려웠습니다. 요금 말고 다른 이유가 있을 때 셀프 호스티드가 제값을 합니다.

![빌려 쓰는 서버 줄과 직접 돌보는 작업실 서버 사이 갈림길에 선 개발자 일러스트](/images/tistory/github-actions-self-hosted-vs-hosted-runner-cost/1.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 한쪽에는 줄지어 나오는 빌려 쓰는 서버, 다른 쪽에는 직접 돌보는 작업실 서버를 두고 갈림길에 선 개발자</p>

## GitHub Actions 요금, 이제 분이 아니라 달러로 빠진다

예전 글을 보면 "Team 플랜은 월 3,000분 무료"라는 설명이 많습니다. 지금 문서는 포함 사용량을 금액으로 적습니다. 비공개 저장소에서 표준 러너를 쓰면 작업 시간에 분당 단가를 곱한 금액이 이 한도에서 빠집니다. 공개 저장소의 표준 러너는 여전히 무료입니다.

| 플랜 | 월 포함 사용량 | Linux 2코어로 환산 | 표준 러너 동시 작업 |
|---|---|---|---|
| Free(조직 포함) | 12달러 | 2,000분 | 20개 |
| Team | 18달러 | 3,000분 | 60개 |
| Enterprise Cloud | 300달러 | 50,000분 | 500개 |

환산값은 Linux 2코어 x64 단가인 분당 0.006달러로 나눈 것입니다. 다른 러너를 쓰면 같은 18달러로 돌릴 수 있는 시간이 크게 달라집니다.

| 비공개 저장소 러너 | 분당 단가 | 18달러로 쓰는 시간 |
|---|---|---|
| Linux 1코어(`ubuntu-slim`) | 0.002달러 | 9,000분 |
| Linux 2코어 arm64 | 0.005달러 | 3,600분 |
| Linux 2코어 x64 | 0.006달러 | 3,000분 |
| Windows 2코어 | 0.010달러 | 1,800분 |
| macOS 3코어 또는 4코어 | 0.062달러 | 약 290분 |

macOS 줄이 눈에 들어옵니다. iOS 앱을 빌드하는 팀이라면 18달러가 다섯 시간도 못 갑니다. 반대로 Linux에서 테스트와 린트만 돌리는 팀은 한도를 다 쓰지 못할 수도 있습니다. "Actions가 비싸다"는 말을 들으면 어느 러너 이야기인지부터 물어야 하는 이유입니다.

놓치기 쉬운 규칙이 하나 더 있습니다. 작업마다 1분 미만은 1분으로 올립니다. 1분 10초짜리 작업 네 개를 병렬로 돌리면 실제 실행은 4분 40초인데 청구는 8분입니다. 한 작업으로 합치면 5분입니다. 린트, 타입 검사, 단위 테스트를 잘게 쪼개 놓았다면 결과를 빨리 보는 대가를 이렇게 내고 있는 셈입니다. (출처: [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [Actions runner pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing))

![작업이 지나갈 때마다 움직이는 계기판과 동전 병을 보는 개발자 일러스트](/images/tistory/github-actions-self-hosted-vs-hosted-runner-cost/2.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 작업이 하나 지나갈 때마다 바늘이 움직이는 계기판과 동전이 쌓이는 유리병을 바라보는 개발자</p>

## 셀프 호스티드 러너 비용을 서울 리전 가격으로 계산하면

이번에는 셀프 호스티드 쪽 견적입니다. GitHub의 비공개 저장소용 Linux 러너가 2코어 8GB이니 같은 크기인 t3.large를 골랐습니다. 서울 리전 온디맨드 가격은 시간당 0.104달러입니다. 디스크는 gp3 100GB, 퍼블릭 IPv4는 하나를 붙였습니다. 30일 내내 켜 두면 이렇게 나옵니다.

- 인스턴스: 0.104달러 × 720시간 = 74.88달러
- 디스크: 0.0912달러 × 100GB = 9.12달러
- 퍼블릭 IPv4: 0.005달러 × 720시간 = 3.60달러
- 합계: 월 87.60달러

Team 플랜에서 호스티드 러너 청구액이 87.60달러가 되려면 한 달에 몇 분을 써야 할까요? 포함 사용량 18달러를 더해 0.006달러로 나누면 됩니다. 팀 숫자로 바꿔 볼 수 있게 짧은 파이썬 코드로 옮겼습니다.

```python
RATE = 0.006        # Linux 2코어 x64, 분당 달러
INCLUDED = 18.0     # Team 플랜 월 포함 사용량, 달러
DISK = 100 * 0.0912 # gp3 100GB, 서울 리전
IPV4 = 0.005        # 퍼블릭 IPv4, 시간당 달러


def breakeven(hourly, hours, people=0.0):
    fixed = hourly * hours + DISK + IPV4 * hours + people
    minutes = (fixed + INCLUDED) / RATE
    return round(fixed, 2), round(minutes)


print("t3.large 상시", breakeven(0.104, 720))
print("m7i.large 상시", breakeven(0.1239, 720))
print("t3.large 근무시간만", breakeven(0.104, 220))
print("t3.large 상시 + 관리 2시간", breakeven(0.104, 720, people=50))
```

실행 결과입니다. 괄호 안은 월 고정비(달러)와 손익분기(분)입니다.

```text
t3.large 상시 (87.6, 17600)
m7i.large 상시 (101.93, 19988)
t3.large 근무시간만 (33.1, 8517)
t3.large 상시 + 관리 2시간 (137.6, 25933)
```

t3.large를 상시로 켜면 월 17,600분이 분기점입니다. 러너 프로세스 하나는 작업을 한 번에 하나씩 처리합니다. 한 달에 22일 일한다고 치면 이 서버는 근무일마다 800분, 약 13시간 20분을 쉬지 않고 돌아야 호스티드와 비용이 같아집니다.

근무 시간이 하루 10시간이고 그 안에서만 작업이 생긴다면 한 대가 처리할 수 있는 최대치는 월 13,200분입니다. 분기점에 닿지 못합니다. 하루 종일 켜 둔 한 대로는 꽉 채워 써도 호스티드보다 비싸다는 뜻입니다. 야간 배치나 정기 테스트가 밤을 채워 주거나, 한 장비에서 러너를 여러 개 돌려도 느려지지 않아야 계산이 뒤집힙니다.

근무 시간인 220시간만 켜면 분기점은 8,517분으로 내려갑니다. 13,200분의 약 65%를 채워야 하니 이것도 넉넉하지는 않습니다. 게다가 t3는 CPU를 계속 쓰는 용도로 싸게 나온 서버가 아닙니다. t3.large의 기준 사용률은 vCPU당 30%입니다. 무제한 모드에서 24시간 평균이 이를 넘으면 초과분이 따로 청구됩니다. 빌드가 CPU를 오래 붙잡는다면 m7i.large 쪽 숫자를 보는 편이 안전합니다. (출처: [AWS 버스트 인스턴스 무제한 모드](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/burstable-performance-instances-unlimited-mode-concepts.html))

작은 팀의 사용량도 넣어 봤습니다. 하루 30번 실행하고 한 번에 청구 시간이 8분씩 나온다면 22일에 5,280분입니다. 금액으로 31.68달러, 포함 사용량을 빼면 13.68달러입니다. 이 돈을 아끼려고 서버를 한 대 더 돌볼 이유는 없습니다. 위 계산은 두 러너의 작업 속도가 같다고 본 것입니다. 캐시가 로컬 디스크에 남아 작업 시간이 크게 줄어드는 프로젝트라면 실제로 같은 작업을 양쪽에서 돌려 보고 분 수를 고쳐 넣어야 합니다.

## 계산서에 안 찍히는 비용

앞의 코드 마지막 줄에는 관리 비용 50달러를 넣었습니다. 시간당 25달러로 가정해 한 달에 두 시간만 손을 댄다고 본 금액입니다. 그것만으로 분기점이 25,933분까지 올라갑니다. 두 시간은 넉넉하게 잡은 숫자가 아닙니다. 셀프 호스티드로 옮기면 이런 일이 우리 몫이 됩니다.

- **운영체제와 도구 업데이트:** GitHub가 자동으로 올려 주는 것은 러너 프로그램뿐입니다. OS 패치, Docker, 언어 런타임은 직접 챙겨야 합니다.
- **러너 버전 기한:** 자동 업데이트를 끄면 새 버전이 나온 뒤 63일 안에 올려야 합니다. 넘기면 GitHub가 작업을 보내지 않습니다. 컨테이너 이미지에 러너 버전을 고정해 둔 팀이 특히 조심할 부분입니다.
- **디스크 청소:** 호스티드 러너는 보통 작업마다 새 가상 머신을 받습니다. 계속 쓰는 러너에는 이미지와 빌드 결과가 쌓입니다. 정리 방법은 [도커 디스크 용량 글](/posts/docker-disk-full-overlay2-cleanup/)에 적어 뒀습니다.
- **멈춤 감지:** 조건에 맞는 러너가 꺼져 있으면 작업은 바로 실패하지 않고 대기합니다. 24시간이 지나야 실패합니다. 알림이 없으면 "오늘따라 CI가 느리네" 하다가 배포를 놓칩니다.

![밤에 서버를 열고 정비하는 관리자 일러스트](/images/tistory/github-actions-self-hosted-vs-hosted-runner-cost/3.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 늦은 밤 서버를 열어 놓고 기름을 치고 나사를 조이는 관리자</p>

요금 정책이 바뀔 가능성도 남아 있습니다. GitHub는 2025년 12월에 셀프 호스티드 러너에도 분당 0.002달러를 받겠다고 발표했다가, 이용자 의견을 듣고 시행을 미루며 다시 검토하겠다고 했습니다. 취소가 아니라 연기입니다. 현재 문서에는 무료로 나오지만, 장비를 여러 해 쓸 생각으로 산다면 이 단가를 한 번 넣어 보는 게 좋습니다. 월 17,600분이면 포함 사용량을 빼기 전 금액으로 35.20달러입니다. (출처: [GitHub Changelog](https://github.blog/changelog/2025-12-16-coming-soon-simpler-pricing-and-a-better-experience-for-github-actions/))

## 보안은 비용보다 먼저 볼 조건

공개 저장소라면 고민이 짧아집니다. GitHub는 셀프 호스티드 러너를 비공개 저장소에서만 쓰라고 권합니다. 누구나 포크해서 풀 리퀘스트를 보낼 수 있고, 그 안의 코드가 우리 장비에서 실행될 수 있기 때문입니다. 표준 호스티드 러너는 공개 저장소에서 무료이니 비용으로도 옮길 이유가 없습니다.

비공개라고 안심할 일도 아닙니다. 공식 보안 문서는 저장소를 포크하고 풀 리퀘스트를 열 수 있는 사람, 보통 읽기 권한이 있는 사람이면 러너 환경을 장악할 수 있다고 경고합니다. 외주 인력이나 퇴사 예정자에게 읽기 권한만 줬다는 사실이 방어선이 되지 못합니다.

![작업실 문 앞의 낯선 상자와 서버 옆 열쇠를 지키는 개 일러스트](/images/tistory/github-actions-self-hosted-vs-hosted-runner-cost/4.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 열린 작업실 문 앞에 도착한 낯선 상자와 안쪽 탁자에 놓인 열쇠 꾸러미, 그 사이를 지키는 개</p>

도입한다면 저는 아래 네 가지를 최소 조건으로 잡겠습니다.

1. **러너 그룹으로 저장소를 나눈다.** 조직 전체에 열어 둔 러너 하나가 뚫리면 여러 저장소가 같이 위험해집니다. 배포용과 테스트용은 그룹도 장비도 따로 둡니다.
2. **한 작업만 받고 사라지게 한다.** 등록할 때 `--ephemeral`을 붙이면 작업 하나를 처리한 뒤 등록이 풀립니다. 장비를 비우는 일까지 해 주지는 않으므로 초기화 자동화는 따로 만들어야 합니다.
3. **장비에 비밀을 두지 않는다.** SSH 키와 장기 액세스 키를 치우고, 클라우드 접근은 OIDC로 짧게 쓰는 토큰을 받습니다. 이미 키가 파일로 돌아다닌다면 [.env 파일 관리 글](/posts/env-secret-management-guide/)의 순서대로 교체부터 하는 게 맞습니다.
4. **네트워크를 좁힌다.** 러너에서 운영 DB나 클라우드 메타데이터 서비스에 닿을 수 있는지 확인합니다. 편하려고 운영 서버에 러너를 같이 올리는 구성은 피합니다.

워크플로에 `if` 조건을 넣어 포크를 거르는 방법은 실수를 줄이는 용도로만 봐야 합니다. `pull_request` 이벤트에서는 요청을 보낸 쪽이 워크플로 파일까지 고칠 수 있습니다. 경계는 파일 안의 조건문이 아니라 러너 그룹과 저장소 권한에 둬야 합니다. (출처: [GitHub Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use), [Self-hosted runners reference](https://docs.github.com/en/actions/reference/runners/self-hosted-runners))

## 러너를 옮기기 전에 줄일 수 있는 분부터 줄인다

서버를 준비하는 데 하루를 쓰느니 그 하루로 워크플로를 먼저 손보는 편을 권합니다. 같은 브랜치에 커밋을 연달아 올릴 때 앞선 실행을 취소하고, 멈춘 작업에 시간 제한을 걸고, 가벼운 작업을 싼 러너로 보내는 것만으로도 청구 시간이 줄어듭니다.

```yaml
name: ci
on:
  pull_request:

concurrency:
  group: ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  lint:
    runs-on: ubuntu-slim
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/lint.sh

  test:
    runs-on: ${{ vars.CI_RUNNER || 'ubuntu-latest' }}
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/test.sh
```

스크립트 두 개는 각자 쓰는 명령으로 바꾸면 됩니다. `ubuntu-slim`은 1코어 컨테이너에서 돌고 작업 시간이 15분으로 제한되며 Docker-in-Docker를 지원하지 않습니다. 린트나 라벨 붙이기 같은 일에 어울립니다. 배포 워크플로에는 `cancel-in-progress`를 그대로 복사하지 마세요. 배포 도중에 끊기면 뒷수습이 더 큽니다.

`test` 작업의 `runs-on`은 나중을 위한 장치입니다. 조직이나 저장소 변수 `CI_RUNNER`에 셀프 호스티드 러너의 라벨을 넣으면 그쪽으로 가고, 변수를 지우면 다음 실행부터 호스티드로 돌아옵니다. 장비가 죽었을 때 워크플로 파일을 고치는 커밋 없이 우회할 길이 생깁니다. 설치 시간이 대부분을 차지한다면 [GitHub Actions 캐시 체크리스트](/posts/github-actions-cache-checklist/)도 함께 보세요.

속도가 문제라면 더 큰 호스티드 러너도 후보입니다. Linux 4코어는 분당 0.012달러로 2코어의 두 배입니다. 작업 시간이 정확히 절반이 되면 비용은 같고 기다리는 시간만 줄어듭니다. 코어를 다 쓰지 못하는 작업이면 돈만 더 냅니다. Team 이상 플랜과 결제 수단이 필요합니다.

## 그래도 셀프 호스티드 러너가 맞는 팀

분당 단가 말고 다른 이유가 분명하면 계산이 달라집니다. 사내망 안에 있는 DB나 장비에 붙어서 테스트해야 하는 경우, 특수한 GPU나 실제 단말기가 필요한 경우, 호스티드 러너의 14GB 저장 공간으로 감당할 수 없는 빌드가 여기에 들어갑니다. macOS 빌드가 많고 이미 놀고 있는 Mac이 있는 팀도 따져 볼 만합니다. 월 1,000분이면 호스티드 단가로 62달러이고, 표준 macOS 동시 작업은 Team 플랜에서도 5개까지입니다.

고정 IP가 유일한 이유라면 한 번 더 확인해 보세요. 대형 러너에는 고정 퍼블릭 IP를 추가 요금 없이 붙일 수 있습니다. 방화벽 허용 목록 때문에 서버를 새로 운영하는 것보다 단순합니다. 지금 표준 러너의 IP 대역을 허용해 둔 팀도 점검할 게 있습니다. 2026년 10월 28일 발표에 따르면 일부 Linux 작업이 AWS에서도 실행됩니다. Azure 대역만 열어 뒀다면 접속이 막힐 수 있습니다. (출처: [GitHub Changelog, 2026-10-28](https://github.blog/changelog/2026-10-28-github-actions-adds-multi-cloud-compute-to-improve-reliability/))

쿠버네티스를 이미 운영하고 다룰 사람이 있다면 Actions Runner Controller로 필요한 만큼만 러너를 띄울 수 있습니다. 유휴 시간이 줄어드니 앞의 손익 계산에서 가장 불리했던 부분이 사라집니다. 다만 러너 때문에 쿠버네티스를 새로 들이는 건 순서가 뒤집힌 선택입니다.

## 시험 운영은 작업 하나로 시작한다

옮기기로 마음이 기울었어도 전체 워크플로를 한꺼번에 보내지는 않는 편이 낫습니다. 비공개 저장소 하나에서 청구 시간이 가장 긴 작업 하나를 고릅니다. 배포나 운영 비밀을 쓰는 작업은 뺍니다. 두 주 정도 돌리면서 세 가지를 적습니다.

- **실행 시간:** 같은 커밋을 양쪽에서 돌려 비교합니다. 캐시가 비어 있을 때와 차 있을 때를 나눠 적습니다.
- **대기 시간:** 작업이 줄을 서기 시작하면 한 대로는 모자란다는 신호입니다. 두 대가 되는 순간 고정비도 두 배가 됩니다.
- **손댄 시간:** 디스크를 비우고 러너를 다시 켜는 데 쓴 시간을 빠짐없이 적습니다. 기록하지 않으면 공짜처럼 느껴지는 항목입니다.

되돌리는 조건도 시작 전에 정해 둡니다. 관리 시간이 한 달 두 시간을 넘거나 러너가 멈춰 배포가 밀린 일이 생기면 변수를 지우고 호스티드로 돌아오는 식입니다. 숫자가 없으면 이미 만든 서버가 아까워서 계속 쓰게 됩니다. 일회용 러너로 시험한다면 로그를 바깥 저장소로 보내는 설정부터 넣으세요. 장비와 함께 로그가 사라지면 실패 원인을 찾을 방법이 없습니다.

## 우리 팀은 어느 쪽일까

| 상황 | 먼저 고를 쪽 | 확인할 것 |
|---|---|---|
| 공개 저장소 | 표준 호스티드 | 무료 범위, 대형 러너는 유료 |
| Linux 위주, 월 8,000분 이하 | 표준 호스티드 | 중복 실행 취소, 캐시, 작업 쪼개기 |
| 느려서 답답하지만 관리할 사람이 없음 | 대형 호스티드 | 코어를 늘렸을 때 실제로 줄어드는 시간 |
| 밤낮으로 작업이 이어지고 월 2만 분 이상 | 셀프 호스티드 시험 운영 | 같은 작업의 실행 시간, 월 관리 시간 |
| 사내망, 특수 장비, 큰 디스크가 필요 | 필요한 작업만 셀프 호스티드 | 러너 그룹 분리, 장비 초기화 |

8,000분과 2만 분은 앞에서 구한 서울 리전 분기점 근처에서 제가 끊은 숫자입니다. 쓰는 인스턴스가 다르면 이 선도 움직입니다.

당장 할 일은 서버 견적이 아니라 사용량 보고서 내려받기입니다. GitHub 결제 화면에서 받는 보고서에는 날짜, 저장소, SKU별 수량과 금액이 들어 있고, 상세 보고서에는 워크플로 경로까지 나옵니다. 비용이 큰 순서로 세워 보면 옮겨야 할 작업이 한두 개로 좁혀지거나, 옮길 필요가 없다는 답이 나옵니다. 예산 알림을 75%, 90%, 100%에 걸어 두는 것까지 하면 다음 달 청구서를 보고 놀랄 일은 줄어듭니다.

## 확인한 문서

- [GitHub Docs, Self-hosted runners](https://docs.github.com/en/actions/concepts/runners/self-hosted-runners)
- [GitHub Docs, GitHub-hosted runners reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)
- [GitHub Docs, Actions limits](https://docs.github.com/en/actions/reference/limits)
- [GitHub Docs, 러너 그룹 접근 관리](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/manage-access)
- [GitHub Docs, Contexts reference](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts)
- [GitHub Docs, Billing reports reference](https://docs.github.com/en/billing/reference/billing-reports)
- [GitHub Docs, 예산과 알림 설정](https://docs.github.com/en/billing/how-tos/set-up-budgets)
- [AWS 가격 목록, 서울 리전 EC2(2026-12-28 게시, 약 195MB CSV)](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonEC2/current/ap-northeast-2/index.csv)
- [AWS News Blog, 퍼블릭 IPv4 요금](https://aws.amazon.com/blogs/aws/new-aws-public-ipv4-address-charge-public-ip-insights/)
