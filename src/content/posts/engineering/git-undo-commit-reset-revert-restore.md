---
title: "git 커밋 취소, reset·revert·restore 고르는 기준과 reflog로 되살리는 법"
slug: "git-undo-commit-reset-revert-restore"
author: "감성개발자"
date: "2027-01-02"
summary: "git 커밋 취소 방법을 push 전과 후로 나눠 비교합니다. reset의 soft·mixed·hard 차이, --hard 대신 --keep을 쓰는 이유, 병합 커밋 revert의 함정, 강제 push 안전장치, 지운 커밋을 reflog로 찾는 과정을 임시 저장소에서 직접 돌린 출력과 함께 담았습니다."
oneLineSummary: "push 전이면 reset, push했으면 revert, 파일만 바꿀 거면 restore. 지웠다면 reflog부터 봅니다."
tags: ["Git", "GitHub", "버전관리", "개발팁", "troubleshooting"]
status: "published"
---

```text
 ! [rejected]        main -> main (non-fast-forward)
error: failed to push some refs to 'origin'
hint: Updates were rejected because the tip of your current branch is behind
hint: its remote counterpart. If you want to integrate the remote changes,
hint: use 'git pull' before pushing again.
```

방금 올린 커밋을 지우려고 `git reset --hard HEAD~1`을 치고 다시 push하면 이런 메시지가 나옵니다. 힌트대로 `git pull`을 하면 지웠던 커밋이 그대로 돌아옵니다. 짜증이 나서 `--force`를 붙이면 push는 됩니다. 그사이 동료가 올린 커밋도 함께 사라질 수 있다는 점은 아무도 알려 주지 않습니다.

git 커밋 취소가 헷갈리는 건 명령이 여러 개라서가 아니라, "취소"라는 한 단어에 서로 다른 일이 섞여 있어서입니다. 커밋만 풀고 코드는 남기고 싶은 사람이 있고, 코드까지 버리고 싶은 사람이 있습니다. 이미 배포된 변경을 되돌려야 하는 사람도 있습니다. 저는 명령을 고르기 전에 두 가지를 먼저 봅니다. 그 커밋이 내 컴퓨터 밖으로 나갔는지, 지금 커밋하지 않은 작업이 남아 있는지입니다.

아래 출력은 2027년 1월 2일에 Git 2.54.0으로 임시 저장소를 만들어 직접 돌린 결과입니다. 해시는 실행할 때마다 달라지고, 긴 경로는 줄였습니다.

![구슬 줄의 마지막 구슬을 풀지 고민하는 개발자로 나타낸 git 커밋 취소 일러스트](/images/tistory/git-undo-commit-reset-revert-restore/1.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 구슬을 꿰어 만든 줄에서 마지막 구슬을 풀지 말지 고민하는 개발자</p>

## git 커밋 취소 전에 확인할 두 줄

```bash
git status --short                 # 커밋하지 않은 작업이 있는가
git fetch && git branch -r --contains HEAD   # 이 커밋이 원격에 있는가
```

첫 줄에 뭐라도 나오면 `--hard`는 잠시 잊습니다. 커밋하지 않은 수정은 Git이 되살려 줄 방법이 거의 없습니다. 둘째 줄이 `origin/main`이나 `origin/내브랜치`를 출력하면 그 커밋은 이미 밖에 있습니다. 아무것도 나오지 않으면 적어도 내가 받아 온 원격 브랜치에는 없다는 뜻이라 자유롭게 고쳐 쓸 수 있습니다.

두 답을 얻었으면 표에서 자기 상황을 찾으면 됩니다.

| 상황 | 쓸 명령 | 코드는 어떻게 되나 |
|---|---|---|
| 메시지를 잘못 썼거나 파일 하나를 빠뜨렸다, push 전 | `git commit --amend` | 그대로, 커밋만 새로 만들어짐 |
| 커밋을 풀어서 다시 나누고 싶다, push 전 | `git reset HEAD~1` | 그대로, 스테이징만 풀림 |
| 커밋과 코드를 모두 버린다, push 전 | `git reset --keep HEAD~1` | 그 커밋의 변경이 사라짐 |
| 공유 브랜치에 이미 push했다 | `git revert <커밋>` | 반대 변경이 새 커밋으로 쌓임 |
| 커밋은 두고 파일 하나만 예전으로 | `git restore --source=<커밋> <파일>` | 그 파일만 바뀜 |

## 마지막 커밋만 고칠 때는 amend

가장 흔한 실수는 커밋 메시지 오타와 빠뜨린 파일입니다. 이 정도면 커밋을 풀 필요도 없습니다.

```bash
git commit --amend -m "로그인 폼 검증 추가"   # 메시지만 바꾼다
git add f.txt && git commit --amend --no-edit   # 빠뜨린 파일을 넣고 메시지는 유지
```

이름은 수정이지만 실제로는 새 커밋을 만들어 바꿔치기하는 명령입니다. 실험에서도 해시가 `57e1180`에서 `33b26af`로 바뀌었습니다. push한 커밋을 amend하면 맨 앞에서 본 거부 메시지를 똑같이 만납니다. 글자 하나 고쳤을 뿐인데 왜 push가 안 되는지, 그 이유가 여기에 있습니다. 공유 브랜치의 메시지 오타는 그냥 두는 편이 낫습니다. 오타보다 강제 push가 훨씬 비쌉니다.

스테이징해 둔 다른 파일이 있으면 amend할 때 함께 들어간다는 점도 조심해야 합니다. 메시지만 고치려 했다면 `git status`부터 봅니다.

## reset의 soft·mixed·hard, 어디까지 되감는가

Git은 내용을 세 군데에 둡니다. 마지막 커밋(HEAD), 다음 커밋에 담으려고 올려 둔 스테이징 영역, 편집기로 열어 보는 작업 폴더입니다. `git reset`은 브랜치가 가리키는 커밋을 옮기고, 옵션에 따라 뒤의 두 곳을 어디까지 맞출지 정합니다. 같은 커밋을 세 옵션으로 풀어 보면 차이가 눈에 들어옵니다.

| 옵션 | 실행 뒤 `git status --short` | 한 줄 추가했던 app.txt |
|---|---|---|
| `--soft` | `M  app.txt` (스테이징된 상태) | 추가한 줄 남음 |
| `--mixed` (기본값) | ` M app.txt` (수정만 된 상태) | 추가한 줄 남음 |
| `--hard` | app.txt 표시 없음 | 추가한 줄 사라짐 |

커밋 여러 개를 하나로 합칠 때는 `--soft`가 편합니다. `git reset --soft HEAD~3` 뒤에 바로 커밋하면 세 개가 하나로 묶입니다. 한 커밋에 로그인 수정과 오타 수정이 섞여 있어 나누고 싶다면 기본값인 `--mixed`로 풀고 `git add -p`로 조각조각 담습니다.

추적하지 않는 새 파일은 세 옵션 모두 그대로 남았습니다. 그렇다고 안심할 일은 아닙니다. 되돌아갈 커밋에 같은 이름의 파일이 있으면 이야기가 달라집니다. 이 조건을 만들어 `--hard`를 돌려 보니 경고 한 줄 없이 제가 만든 파일을 옛 내용으로 덮어썼습니다. 공식 문서에도 추적하지 않는 파일을 덮어쓸 수 있다고 적혀 있습니다.

저장소의 첫 커밋은 `HEAD~1`이 없어서 reset이 실패합니다. 이때는 `git update-ref -d HEAD`로 커밋만 지울 수 있고, 파일은 스테이징된 채 남습니다.

![작업 폴더와 스테이징과 커밋을 세 개의 상자로 나타낸 일러스트](/images/tistory/git-undo-commit-reset-revert-restore/2.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 작업 폴더, 스테이징, 커밋을 세 개의 상자로 나타낸 작업대</p>

### 버릴 때도 --hard 대신 --keep

검색하면 "코드까지 지우려면 `--hard`"라는 답이 가장 먼저 나옵니다. 저는 `--keep`을 먼저 권합니다. 커밋을 버리는 결과는 같은데, 커밋하지 않은 작업을 대하는 태도가 다릅니다. `--hard`는 묻지 않고 지웁니다. `--keep`은 지울 커밋과 상관없는 파일의 수정은 남겨 두고, 같은 파일을 고치던 중이면 아예 멈춥니다.

```text
$ git reset --keep HEAD~1
error: Entry 'other.txt' not uptodate. Cannot merge.
fatal: Could not reset index file to revision 'HEAD~1'.
```

에러 문구는 불친절하지만 뜻은 고맙습니다. 이대로 진행하면 `other.txt`에 쓰던 내용이 날아가니 먼저 커밋하거나 `git stash`로 치워 두라는 말입니다. 손이 기억하는 명령을 하나 바꾸는 것만으로 되살리기 힘든 사고 한 종류가 줄어듭니다.

### 브랜치를 잘못 골라 커밋했을 때

기능 브랜치에 올려야 할 커밋을 `main`에 해 버린 경우입니다. 코드를 복사해 둘 필요 없이 이름표만 옮기면 됩니다.

```bash
git branch feature/login     # 지금 커밋에 새 브랜치 이름을 붙인다
git reset --keep HEAD~1      # main은 한 칸 뒤로
git switch feature/login     # 커밋은 여기 그대로 있다
```

순서가 중요합니다. 브랜치를 먼저 만들어 두면 reset을 잘못해도 커밋을 가리키는 이름이 남습니다. 커밋이 두 개였다면 숫자만 `HEAD~2`로 바꿉니다.

### 원치 않는 병합이 pull에 딸려 왔을 때

`git pull`을 했다가 생각지 못한 병합 커밋이 생기는 일도 있습니다. 아직 push하지 않았다면 `git reset --keep ORIG_HEAD`로 pull 직전 커밋으로 돌아갑니다. Git은 병합이나 reset을 하기 전에 원래 위치를 `ORIG_HEAD`에 적어 둡니다. 동료의 커밋이 섞인 저장소에서 해 보니 병합 전의 제 커밋으로 정확히 돌아왔고, 동료의 커밋은 원격에 그대로 있었습니다. 병합하다 충돌이 나서 멈춘 상태라면 reset까지 갈 것 없이 `git merge --abort`면 됩니다.

## push한 커밋은 revert로 되돌린다

이미 공유한 커밋에는 `git revert`를 씁니다. 기록을 지우는 대신 반대 방향의 변경을 새 커밋으로 얹습니다. 기록이 앞으로만 나아가니 강제 push가 필요 없고, 동료는 평소처럼 pull만 하면 됩니다.

```text
$ git revert --no-edit b9773e6
[main 63fcfcd] Revert "login form"

$ git log --oneline
63fcfcd Revert "login form"
8ba9a11 two
b9773e6 login form
20f682e base
```

"실수한 기록이 남아서 지저분하다"는 말도 이해는 됩니다. 하지만 운영 브랜치에서는 그 지저분함이 쓸모 있습니다. 언제 들어갔다가 언제 빠졌는지 나중에 장애 시간과 맞춰 볼 수 있으니까요. 예전에 [merge와 rebase 고르는 기준](/posts/git-merge-vs-rebase-when-to-use/)에서 쓴 것처럼, 소규모 팀에서 제가 자주 수습한 사고는 히스토리를 예쁘게 만들려다 남의 작업을 날린 경우였습니다. 공유 브랜치의 미관은 그만한 값을 치를 일이 아닙니다.

연속된 커밋을 한꺼번에 되돌릴 때는 범위를 주고 `--no-commit`을 붙입니다. 커밋마다 되돌리기 커밋이 생기지 않고 하나로 묶을 수 있습니다.

```bash
git revert --no-commit HEAD~3..HEAD
git commit -m "Revert: 결제 화면 개편 3건"
```

되돌리려는 줄을 뒤 커밋이 또 고쳤다면 충돌이 납니다. 충돌을 풀고 `git add`한 뒤 `git revert --continue`로 이어가거나, 자신이 없으면 `git revert --abort`로 시작 전 상태로 돌아옵니다. 급한 장애 중이라면 저는 오래 붙들지 않겠습니다. 충돌이 여러 파일로 번지면 이전 버전을 다시 배포해 서비스를 먼저 살리고, 코드는 그다음에 차분히 되돌리는 편이 낫습니다.

### revert가 되돌리지 못하는 것

revert는 저장소의 파일만 되돌립니다. 이미 실행된 일은 그대로 남습니다. 이 차이를 놓치면 코드는 예전인데 서비스는 예전이 아닌 상태가 됩니다.

- **데이터베이스 구조:** 컬럼을 추가한 마이그레이션이 이미 돌았다면 revert해도 컬럼은 남습니다. Laravel이라면 되돌리는 코드인 `down` 메서드가 마이그레이션 파일 안에 있습니다. revert를 먼저 배포하면 그 파일도 함께 사라집니다. 구조까지 되돌려야 한다면 `migrate:rollback`을 파일이 있을 때 먼저 실행할지부터 정합니다.
- **새 형식으로 쌓인 데이터:** 배포된 동안 저장된 값을 옛 코드가 읽을 수 있는지 확인합니다. 읽지 못한다면 되돌리는 대신 고쳐서 앞으로 나가는 편이 안전합니다.
- **밖으로 나간 것:** 발송된 메일, 외부 API 호출, 사용자 브라우저에 남은 캐시는 Git과 상관이 없습니다.

컬럼을 지우는 변경이라면 더 까다롭습니다. 옛 코드가 찾는 컬럼이 이미 없으니 revert가 장애를 새로 만듭니다. 저는 그래서 컬럼 삭제를 기능 변경과 같은 PR에 넣지 않는 쪽을 기본값으로 잡습니다. 코드를 먼저 내보내고, 되돌릴 일이 없겠다 싶을 때 컬럼을 지우면 그사이에는 revert 한 번으로 돌아갈 수 있습니다.

되돌리기 커밋의 메시지도 기본값 그대로 두지 말고 이유를 한 줄 보태길 권합니다. 기본 메시지에는 어떤 커밋을 되돌렸는지만 적힙니다. 몇 달 뒤에 같은 기능을 다시 넣으려는 사람이 알고 싶은 건 왜 뺐는지입니다.

![이어진 줄에 새 구슬을 덧붙이는 두 동료로 나타낸 git revert 일러스트](/images/tistory/git-undo-commit-reset-revert-restore/3.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 이어진 줄을 자르지 않고 반대 색 구슬을 덧붙여 균형을 맞추는 두 동료</p>

## 병합 커밋을 revert하면 생기는 함정

PR을 병합 커밋으로 합친 저장소에서는 revert가 바로 먹히지 않습니다.

```text
$ git revert --no-edit HEAD
error: commit 9d0280e8e17daa0770eea322f922b9118afc132d is a merge but no -m option was given.
fatal: revert failed
```

병합 커밋은 부모가 둘이라 어느 쪽을 기준으로 되돌릴지 알려 줘야 합니다. `main`에서 기능 브랜치를 합쳤다면 보통 첫 번째 부모가 `main`이므로 `git revert -m 1 <병합 커밋>`을 씁니다. 스쿼시로 합친 PR은 부모가 하나인 평범한 커밋이라 `-m`이 필요 없습니다.

진짜 함정은 그다음입니다. 되돌린 기능을 같은 브랜치에서 고친 다음 다시 병합하면, 새로 고친 커밋만 들어오고 처음에 만든 코드는 돌아오지 않습니다. 실험에서도 그랬습니다. `f1.txt`를 추가한 브랜치를 병합했다가 revert하고, 같은 브랜치에 `f2.txt`를 더해 다시 병합했더니 `main`에는 `f2.txt`만 있었습니다. Git이 보기에 `f1.txt` 커밋은 이미 병합된 것이고, 그 뒤에 누군가 일부러 지웠으니 되살릴 이유가 없습니다.

Git 저장소의 안내 문서는 이럴 때 되돌리기 커밋을 다시 되돌리라고 설명합니다.

```text
$ git revert --no-edit 4750a5b
[main 6ee09d7] Reapply "Merge feat"
```

이러고 나면 `f1.txt`와 `f2.txt`가 모두 보입니다. 다만 같은 문서는 기능 브랜치를 새 `main` 위에 다시 만든 경우라면 이 방법이 오히려 겹치는 충돌을 만든다고 경고합니다. 병합을 되돌린 PR에는 "다시 합칠 때 이 revert를 먼저 되돌릴 것"이라고 한 줄 적어 두면 좋습니다. 두 주 뒤에 그 브랜치를 잡는 사람이 내가 아닐 수도 있습니다.

GitHub에서는 병합된 PR 아래쪽의 Revert 버튼으로 되돌리기 PR을 만들 수 있습니다. 쓰기 권한이 있어야 버튼이 보입니다. 명령어보다 느려 보여도 리뷰와 CI를 한 번 더 거친다는 장점이 있습니다.

## 그래도 강제 push가 필요하다면

혼자 쓰는 기능 브랜치라면 push한 커밋을 고쳐 쓰고 덮어써도 괜찮습니다. 리뷰 전에 커밋을 다듬는 일은 흔하니까요. 그때도 `--force`는 쓰지 않는 쪽을 권합니다.

| 실험 조건: 내가 reset하는 사이 동료가 push함 | 결과 |
|---|---|
| `--force-with-lease` | 거부됨 (stale info) |
| `git fetch`를 한 뒤 `--force-with-lease` | 통과, 동료 커밋이 원격 브랜치에서 빠짐 |
| `git fetch`를 한 뒤 `--force-with-lease --force-if-includes` | 거부됨 (remote ref updated since checkout) |

가운데 줄을 눈여겨봐야 합니다. `--force-with-lease`는 원격 브랜치가 내가 마지막으로 받아 온 위치와 같은지만 확인합니다. fetch를 하면 그 위치가 동료의 커밋까지 따라가니, 내용을 보지 않았어도 본 것으로 치고 통과시킵니다. 공식 문서도 편집기처럼 뒤에서 몰래 fetch하는 프로그램이 있으면 보호가 쉽게 무너진다고 적었습니다. 편집기의 자동 fetch를 켜 두었다면 `--force-if-includes`까지 붙여야 안심이 됩니다.

강제 push로 커밋을 지웠다고 끝도 아닙니다. 동료의 로컬에는 그 커밋이 그대로 있습니다. 실험에서 동료 쪽 저장소는 강제 push 뒤에 `git pull`을 해도 "Already up to date"라고 답했고, 상태는 원격보다 두 커밋 앞선 것으로 나왔습니다. 동료가 아무 생각 없이 push하는 순간 지운 커밋이 되살아납니다. 공유 브랜치라면 강제 push 전에 사람에게 먼저 말해야 하는 이유입니다.

### 비밀번호를 커밋했다면 순서가 다르다

API 키나 비밀번호가 들어간 커밋을 push했다면 기록 지우기는 첫 번째 할 일이 아닙니다. GitHub 문서는 그 값을 먼저 폐기하거나 교체하라고 안내합니다. 더는 쓸 수 없는 값이 되면 기록을 고쳐 쓸 필요가 대체로 없다고도 덧붙입니다. 기록을 고쳐 강제 push해도 다른 사람의 복제본이나 포크, 커밋 해시로 바로 여는 GitHub 화면에는 내용이 남아 있을 수 있습니다. 애초에 커밋에 들어가지 않게 하는 방법은 [환경 변수와 비밀 값 관리 글](/posts/env-secret-management-guide/)에 따로 적어 두었습니다.

## 지운 커밋을 reflog로 되살리기

reset을 잘못했다는 걸 알아챈 순간에는 새 명령을 더 치지 말고 `git reflog`부터 봅니다. 내 저장소에서 HEAD가 옮겨 다닌 기록입니다. 브랜치를 통째로 지운 상황을 만들어 봤습니다.

```text
$ git branch -D work
Deleted branch work (was 4b88b37).

$ git reflog
b9773e6 HEAD@{0}: checkout: moving from work to main
4b88b37 HEAD@{1}: commit: work commit
b9773e6 HEAD@{2}: checkout: moving from main to work

$ git branch work-rescue 4b88b37
```

찾은 해시에 브랜치 이름을 붙이면 끝입니다. 방금 한 reset 하나만 무르고 싶다면 앞에서 쓴 `git reset --keep ORIG_HEAD`가 더 짧습니다. 다만 이 값은 병합이나 reset을 할 때마다 바뀝니다. 그 뒤로 다른 명령을 몇 개 더 쳤다면 reflog에서 해시를 직접 고르는 쪽이 확실합니다.

reflog에는 한계가 셋 있습니다.

- **내 컴퓨터에만 있습니다.** 새로 clone한 저장소에는 예전 기록이 없습니다. 동료가 날린 커밋은 동료 컴퓨터에서 찾아야 합니다.
- **기한이 있습니다.** 기본값으로 90일, 현재 브랜치 끝에서 닿지 않는 기록은 30일이 지나면 정리 대상이 됩니다. reset으로 떼어 낸 커밋은 대개 뒤쪽입니다.
- **커밋한 것만 적힙니다.** 저장만 하고 커밋하지 않은 수정은 나오지 않습니다.

마지막 경우에도 `git add`까지 했다면 희망이 조금 있습니다. 새 파일을 스테이징만 하고 `git reset --hard`로 날린 뒤 `git fsck --lost-found`를 돌렸더니 `.git/lost-found/other` 폴더에서 내용이 나왔습니다. 파일 이름은 사라지고 해시만 남으니 하나씩 열어 봐야 합니다. add도 하지 않은 수정은 Git이 본 적이 없습니다. 편집기의 로컬 히스토리 기능을 찾아보는 수밖에 없습니다.

![발자국을 따라가 서랍 속 구슬을 찾는 사람으로 나타낸 git reflog 일러스트](/images/tistory/git-undo-commit-reset-revert-restore/4.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 기록 보관실에서 발자국을 따라가 잃어버린 구슬을 찾는 사람</p>

## 커밋 말고 파일만 되돌릴 때는 restore

커밋은 멀쩡한데 파일 하나만 문제일 때가 더 많습니다. `git restore`는 브랜치를 움직이지 않고 파일 내용만 바꿉니다.

```bash
git restore --staged app.txt             # add만 취소, 수정 내용은 유지
git restore app.txt                      # 수정 내용을 버림
git restore --source=HEAD~1 app.txt      # 한 커밋 전 내용으로 바꿈
```

첫 줄과 둘째 줄은 옵션 하나 차이인데 결과는 정반대입니다. 둘째 줄은 확인을 묻지 않고 작업 내용을 지웁니다. 파일 전체가 망설여지면 `git restore -p app.txt`로 조각마다 물어보게 하면 됩니다. 셋째 줄은 바뀐 내용이 수정 상태로 남으니 `git diff`로 보고 나서 커밋하세요.

몇 주 전에 지운 파일을 되찾을 때도 같은 방법을 씁니다. 먼저 그 파일을 마지막으로 건드린 커밋을 찾습니다. 삭제한 뒤로 다시 만든 적이 없다면 그게 삭제 커밋입니다. 삭제 커밋에는 파일이 없으니 바로 앞 커밋을 가리켜야 합니다.

```bash
git log --oneline -1 -- old.txt             # 파일을 지운 커밋 찾기
git restore --source=<찾은 해시>~1 old.txt   # 지우기 직전 내용으로 되살리기
```

파일 하나 때문에 저장소 전체를 과거로 돌릴 필요는 없습니다. 되살린 파일은 아직 추적하지 않는 상태로 나타나니 내용을 확인하고 `git add`한 뒤 커밋하면 됩니다. 커밋 기록은 앞으로만 쌓이므로 공유 브랜치에서도 마음 놓고 쓸 수 있습니다.

## 겁이 나면 복사본에서 먼저 해 본다

여기까지 읽고도 실제 저장소에서 reset을 치기가 꺼려진다면 그 감각이 맞습니다. 저장소는 그냥 폴더라서 통째로 복사해 연습할 수 있습니다.

```bash
cp -R my-app my-app-practice
cd my-app-practice
git remote remove origin      # 실수로 push되지 않게 원격을 끊는다
```

원격을 끊어 두면 복사본에서 무엇을 하든 동료에게 닿지 않습니다. 커밋하지 않은 수정까지 그대로 복사되니 지금 처한 상황을 똑같이 놓고 명령을 시험할 수 있습니다. 결과가 마음에 들면 원본에서 같은 명령을 한 번 더 칩니다. 신입 개발자에게 reset을 설명할 때도 말보다 이 폴더 하나를 주는 쪽이 빠르다고 생각합니다.

## 오늘 저장소에 넣어 둘 설정 두 줄

사고가 난 순간에 이 글을 다시 찾기는 어렵습니다. 저는 손이 먼저 나가도 덜 다치게 설정으로 박아 두는 편을 좋아합니다.

```bash
git config --global push.useForceIfIncludes true
git config --global alias.undo 'reset --soft HEAD~1'
```

첫 줄을 넣으면 `--force-with-lease`만 쳐도 `--force-if-includes`가 함께 적용됩니다. 둘째 줄은 `git undo`라는 별칭입니다. 마지막 커밋만 풀고 코드와 스테이징은 그대로 두기 때문에 급하게 쳐도 잃을 것이 없습니다. push한 커밋에 쓰면 처음에 본 거부 메시지를 만나게 되는데, 그건 revert로 갈아타라는 신호로 읽으면 됩니다.

서버 쪽 안전장치도 하나 있습니다. GitHub의 브랜치 보호 규칙은 만들기만 해도 해당 브랜치의 강제 push와 삭제를 기본으로 막습니다. 관리자 권한을 가진 사람은 기본 설정에서 예외이고, 무료 플랜에서는 공개 저장소에만 쓸 수 있습니다. 관리자가 저 하나뿐인 팀이라면 그 예외가 곧 저 자신이라, 저는 "설정을 우회하지 못하게 하기" 항목까지 켜는 쪽을 고르겠습니다.

## 확인한 문서

- [Git 공식 문서: git-reset](https://git-scm.com/docs/git-reset)
- [Git 공식 문서: git-revert](https://git-scm.com/docs/git-revert)
- [Git 공식 문서: git-restore](https://git-scm.com/docs/git-restore)
- [Git 공식 문서: git-merge(ORIG_HEAD, --abort)](https://git-scm.com/docs/git-merge)
- [Git 공식 문서: git-commit(--amend)](https://git-scm.com/docs/git-commit)
- [Git 공식 문서: git-push(--force-with-lease, --force-if-includes)](https://git-scm.com/docs/git-push)
- [Git 공식 문서: git-reflog](https://git-scm.com/docs/git-reflog)
- [Git 공식 문서: git-gc(기록 보관 기한)](https://git-scm.com/docs/git-gc)
- [Git 공식 문서: git-fsck(--lost-found)](https://git-scm.com/docs/git-fsck)
- [Git 공식 문서: git-config(push.useForceIfIncludes)](https://git-scm.com/docs/git-config)
- [Pro Git: Reset Demystified](https://git-scm.com/book/en/v2/Git-Tools-Reset-Demystified)
- [Git 저장소: How to revert a faulty merge](https://raw.githubusercontent.com/git/git/master/Documentation/howto/revert-a-faulty-merge.adoc)
- [Laravel 12.x 문서: Database Migrations](https://laravel.com/docs/12.x/migrations)
- [GitHub Docs: Reverting a pull request](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/reverting-a-pull-request)
- [GitHub Docs: Removing sensitive data from a repository](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
- [GitHub Docs: About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
