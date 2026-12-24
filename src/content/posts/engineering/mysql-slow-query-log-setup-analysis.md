---
title: "MySQL 슬로우 쿼리 로그 설정과 읽는 법, 느린 쿼리를 감이 아니라 로그로 찾는 순서"
slug: "mysql-slow-query-log-setup-analysis"
author: "감성개발자"
date: "2026-12-24"
summary: "MySQL 슬로우 쿼리 로그를 켜는 설정(slow_query_log, long_query_time)과 RDS 파라미터 그룹에서 주의할 log_output, 로그 한 건을 읽는 순서, mysqldumpslow·pt-query-digest 요약법, EXPLAIN으로 넘길 쿼리를 고르는 기준을 공식 문서 기준으로 설명합니다."
oneLineSummary: "평균이 아니라 총 시간 순으로 줄을 세우고, 검사한 행과 돌려준 행의 차이가 큰 쿼리부터 EXPLAIN으로 넘기세요."
tags: ["MySQL", "RDS", "데이터베이스", "쿼리", "성능최적화"]
status: "published"
---

"요즘 관리자 화면이 좀 느린데, 어떤 쿼리 때문이에요?" 이 질문에 바로 답할 수 있는 팀은 생각보다 많지 않습니다. 대개는 최근에 고친 코드를 떠올리고, 의심 가는 조인을 하나 골라 인덱스를 붙여 봅니다. 맞으면 다행이고, 틀리면 쓰지도 않는 인덱스만 하나 늘어납니다. MySQL 슬로우 쿼리 로그가 있으면 그 추측을 건너뛸 수 있습니다. 서버가 직접 "이 문장이 몇 초 걸렸고, 몇 행을 뒤졌다"고 적어 주기 때문입니다.

문제는 이 로그가 기본으로 꺼져 있고, 켜더라도 기준 시간이 10초라는 점입니다. 설정 두 개를 손대지 않으면 아무것도 남지 않습니다. 직접 운영하는 서버와 RDS에서 각각 로그를 켜는 것부터 시작합니다. 로그 한 건을 읽고 수천 건을 요약한 뒤, 그중에서 `EXPLAIN`으로 넘길 쿼리를 고릅니다. 설정과 문법은 MySQL 8.4 매뉴얼과 AWS·Percona 문서를 2026년 12월 24일에 열어 확인했습니다. 로그와 요약 예시는 읽는 법을 보여 주려고 만든 샘플이며 실제 서비스의 측정값이 아닙니다.

![데이터베이스에서 나온 상자 중 크고 느린 것만 따로 모으는 MySQL 슬로우 쿼리 로그 비유 일러스트](/images/tistory/mysql-slow-query-log-setup-analysis/1.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 데이터베이스에서 나온 상자들 가운데 크고 느린 상자만 따로 모이는 모습을 지켜보는 개발자</p>

## MySQL 슬로우 쿼리 로그 설정, 네 개만 정하면 됩니다

지금 설정부터 봅니다. `SHOW VARIABLES`는 범위를 적지 않으면 세션 값을 보여 주므로 `GLOBAL`을 붙입니다.

```sql
SHOW GLOBAL VARIABLES
WHERE Variable_name IN
  ('slow_query_log', 'slow_query_log_file', 'long_query_time',
   'log_output', 'log_queries_not_using_indexes', 'log_timestamps');
```

직접 운영하는 서버라면 재시작 없이 켤 수 있습니다.

```sql
SET GLOBAL slow_query_log_file = '/var/log/mysql/mysql-slow.log';
SET GLOBAL long_query_time = 1;
SET GLOBAL log_output = 'FILE';
SET GLOBAL slow_query_log = 'ON';
```

로그 파일은 MySQL 프로세스가 쓸 수 있는 디렉터리에 둡니다. 이름을 따로 정하지 않으면 데이터 디렉터리에 `호스트명-slow.log`로 생깁니다. `SET GLOBAL`로 바꾼 값은 서버를 재시작하면 사라지니, 계속 쓸 설정이라면 옵션 파일에도 적어 둡니다. 옵션 파일 대신 `SET PERSIST`를 쓰면 실행 중인 값과 데이터 디렉터리의 `mysqld-auto.cnf`에 함께 반영됩니다.

```ini
[mysqld]
slow_query_log      = 1
slow_query_log_file = /var/log/mysql/mysql-slow.log
long_query_time     = 1
log_output          = FILE
```

여기서 자주 헷갈리는 게 `long_query_time`입니다. 이 변수에는 전역 값과 세션 값이 따로 있습니다. 전역 값을 바꿔도 이미 붙어 있는 연결의 세션 값은 그대로입니다. 바뀐 값은 새로 접속한 연결부터 적용됩니다. 커넥션 풀을 쓰는 애플리케이션은 연결을 오래 붙잡고 있으니, 기준을 1초로 낮췄는데도 로그가 비어 있을 수 있습니다. 설정이 안 먹는다고 판단하기 전에 애플리케이션을 재시작하거나 풀을 새로 맺어 봅니다. 설정을 실행한 그 세션조차 옛 값을 씁니다.

잘 켜졌는지는 새 세션에서 `SELECT SLEEP(2);`를 실행해 보면 됩니다. 파일에 이 문장이 찍히면 로그 경로와 권한, 기준 시간이 모두 맞은 것입니다.

## long_query_time은 몇 초로 잡을까

기본값 10초는 웹 서비스 기준으로는 너무 깁니다. 사용자는 10초를 기다리지 않습니다. 그렇다고 처음부터 0에 가깝게 내리면 로그가 빠르게 불어납니다. 매뉴얼도 1초보다 작은 값은 테스트 환경에서 쓰거나, 운영에서는 짧은 기간에만 쓰라고 안내합니다.

저는 1초에서 시작하는 쪽을 기본으로 잡습니다. 며칠 모아 상위 쿼리를 고치고, 로그가 한산해지면 0.5초로 내리는 식입니다. 0.1~0.2초까지 내려 보는 건 특정 API의 응답 시간을 집중해서 줄일 때, 시간을 정해 두고 하는 편이 안전합니다. 값은 마이크로초 단위까지 줄 수 있습니다.

![가로대 높이를 조절해 큰 상자만 걸러 내는 long_query_time 기준 비유 일러스트](/images/tistory/mysql-slow-query-log-setup-analysis/2.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 수로 위 가로대의 높이를 레버로 조절해 큰 상자만 바구니로 걸러 내는 사람</p>

함께 살펴볼 옵션도 있습니다. 어떤 기록이 남는지 알고 켜야 합니다.

| 변수 | 기본값 | 하는 일 | 쓰는 기준 |
|---|---|---|---|
| `log_queries_not_using_indexes` | OFF | 인덱스로 행을 좁히지 못한 쿼리를 기준 시간과 상관없이 기록 | 평소에는 끄고, 점검 기간에만 켠다 |
| `log_throttle_queries_not_using_indexes` | 0(제한 없음) | 위 옵션으로 남는 기록을 분당 개수로 제한 | 위 옵션을 켤 때 반드시 같이 정한다 |
| `min_examined_row_limit` | 0 | 검사한 행이 이 값보다 적으면 기록하지 않음 | 작은 테이블 조회가 로그를 채울 때 |
| `log_slow_extra` | OFF | 임시 테이블, 정렬, 읽기 방식 같은 필드를 파일 로그에 추가 | 원인을 더 좁혀야 할 때 |
| `log_slow_admin_statements` | OFF | `ALTER TABLE`, `CREATE INDEX` 같은 관리 문장도 기록 | 배포 중 스키마 변경 시간을 추적할 때 |

`log_queries_not_using_indexes`는 이름 때문에 오해하기 쉽습니다. 매뉴얼에 따르면 인덱스를 전체 스캔한 쿼리도 여기에 걸립니다. 인덱스를 쓰긴 썼지만 행 수를 줄이지 못했기 때문입니다. 몇십 행짜리 코드 테이블을 통째로 읽는 정상적인 조회도 잔뜩 남습니다. 이 옵션만 켜 놓고 나온 목록을 전부 고치려 들면 끝이 없습니다.

직접 운영하는 서버라면 파일 정리도 같이 정해 둡니다. MySQL은 슬로우 로그 파일을 알아서 잘라 주지 않습니다. 기준을 낮추고 잊어버리면 느린 쿼리를 잡으려던 로그가 디스크를 채웁니다. 매뉴얼이 안내하는 방법은 파일 이름을 먼저 바꾸고 로그를 플러시하는 것입니다. 그러면 서버가 원래 이름으로 새 파일을 엽니다. 이름을 바꾸지 않고 플러시만 하면 같은 파일을 닫았다가 다시 열 뿐이라 크기는 그대로입니다.

```bash
cd /var/log/mysql
mv mysql-slow.log mysql-slow.log.$(date +%Y%m%d)
mysqladmin -u admin -p flush-logs
```

이 명령에는 `RELOAD` 권한이 있는 계정이 필요합니다. `flush-logs`는 바이너리 로그도 새 파일로 넘기므로, 슬로우 로그만 다루고 싶다면 SQL에서 `FLUSH SLOW LOGS;`를 씁니다. 매일 새벽에 한 번 돌려 날짜별로 파일을 나눠 두면, 뒤에서 할 요약도 하루 단위로 비교하기 쉬워집니다.

## RDS에서 켜는 법, 파라미터 그룹과 log_output

RDS에서는 옵션 파일을 직접 고치지 않고 DB 파라미터 그룹에서 값을 바꿉니다. 기본 파라미터 그룹은 수정할 수 없으니, 아직 기본 그룹을 쓰고 있다면 사용자 지정 그룹부터 만들어 연결해야 합니다. 새 그룹을 인스턴스에 연결하면 변경된 값은 재부팅 뒤에 적용됩니다. 이미 연결된 그룹에서 동적 파라미터만 바꾸는 경우에는 재부팅 없이 바로 반영됩니다. 장애가 난 날 처음 그룹을 만들면 재부팅까지 필요해지니, 평소에 미리 연결해 두는 게 낫습니다.

```bash
aws rds modify-db-parameter-group \
  --db-parameter-group-name my-mysql84-params \
  --parameters \
    "ParameterName=slow_query_log,ParameterValue=1,ApplyMethod=immediate" \
    "ParameterName=long_query_time,ParameterValue=1,ApplyMethod=immediate" \
    "ParameterName=log_output,ParameterValue=FILE,ApplyMethod=immediate"
```

세 번째 줄의 `log_output`을 눈여겨봅니다. MySQL 자체의 기본값은 `FILE`이지만 RDS for MySQL 문서에는 `TABLE`이 기본으로 적혀 있습니다. 이 상태로 켜면 기록은 파일이 아니라 `mysql.slow_log` 테이블에 쌓입니다. 어떤 값을 고르느냐에 따라 기준 시간을 잡는 법과 로그를 꺼내 보는 법도 달라집니다.

- **TABLE**: SQL로 바로 조회할 수 있어 편합니다. 대신 AWS 문서 기준으로 `long_query_time`에 정수 초만 넣어야 하고, 데이터베이스에 쓰는 양이 늘어 성능이 떨어질 수 있습니다. CloudWatch Logs로도 보낼 수 없습니다.
- **FILE**: 0.5초 같은 소수 기준을 쓸 수 있습니다. 내려받은 파일은 뒤에서 볼 요약 도구에 그대로 넣으면 됩니다. CloudWatch Logs로 내보내려면 이쪽이어야 합니다.

저라면 `FILE`로 두겠습니다. 요약 도구를 쓸 수 있다는 것만으로도 이유가 충분합니다. 파일은 콘솔의 'Logs & events' 탭이나 CLI에서 받습니다. 파일 이름은 추측하지 말고 목록에서 확인합니다.

```bash
# 1) 슬로우 로그 파일 이름 확인
aws rds describe-db-log-files \
  --db-instance-identifier my-db \
  --filename-contains slow

# 2) 위에서 확인한 이름으로 전체 내려받기
aws rds download-db-log-file-portion \
  --db-instance-identifier my-db \
  --log-file-name "확인한-파일-이름" \
  --starting-token 0 \
  --output text > slow.log
```

로그가 얼마나 남는지도 봐 둡니다. RDS는 로그 파일을 한 시간마다 교체하고 2주가 지난 파일을 지웁니다. 로그 파일을 합친 크기가 할당 스토리지의 2%를 넘으면 오래된 파일부터 삭제합니다. 기준 시간을 너무 낮게 잡으면 정작 보고 싶던 시간대의 로그가 밀려 사라질 수 있습니다. 오래 남겨야 한다면 인스턴스 설정의 로그 내보내기에서 슬로우 쿼리 로그를 골라 CloudWatch Logs로 보냅니다. `TABLE`로 이미 쌓아 둔 경우에는 테이블을 직접 비울 수 없고 `CALL mysql.rds_rotate_slow_log;`로 교체합니다. 두 번 연달아 호출해야 예전 데이터가 지워지고 공간이 돌아옵니다.

## 로그 한 건을 읽는 순서

파일에는 이런 덩어리가 반복됩니다.

```text
# Time: 2026-12-23T05:09:46.178534Z
# User@Host: shop_app[shop_app] @  [10.0.1.25]  Id: 48002
# Query_time: 1.250000  Lock_time: 0.000004 Rows_sent: 20  Rows_examined: 1840225
SET timestamp=1798002584;
SELECT id, status, total, created_at FROM orders WHERE user_id = 1148 ORDER BY created_at DESC LIMIT 20;
```

숫자 네 개 중에서 저는 `Query_time`보다 뒤의 두 개를 먼저 비교합니다.

1. **Rows_examined와 Rows_sent의 차이.** 위 예시는 20행을 돌려주려고 184만 행을 검사했습니다. 결과에 비해 뒤진 양이 터무니없이 크면 인덱스나 조건을 고쳐 줄일 여지가 있다는 신호입니다. 다만 `COUNT`나 `SUM` 같은 집계는 원래 많이 읽고 적게 돌려주니 이 비율만으로 잘못됐다고 볼 수 없습니다.
2. **Query_time.** CPU를 쓴 시간이 아니라 실제로 흐른 시간입니다. 매뉴얼은 한가할 때 기준 아래였던 쿼리가 부하가 높을 때는 기준을 넘을 수 있다고 설명합니다. 한 번 찍혔다고 범인으로 몰면 안 되는 이유입니다.
3. **Lock_time.** 잠금을 얻는 데 걸린 시간입니다. 이 값이 크면 쿼리 모양보다 누가 잠금을 쥐고 있었는지를 봐야 합니다. 그럴 때는 [MySQL 데드락 원인 찾기](/posts/mysql-deadlock-innodb-status/)에서 다룬 잠금 조회 쪽으로 넘어갑니다.
4. **시각.** `SET timestamp`는 문장이 실행을 시작한 시점입니다. 로그에는 실행이 끝나고 잠금까지 풀린 뒤에 기록되므로, 적힌 순서가 실행 순서와 다를 수 있습니다. `log_timestamps` 기본값은 UTC입니다. `# Time`의 05시는 한국 시간으로 오후 2시입니다.

여기까지 봐도 원인이 안 잡히면 그때 `log_slow_extra`를 켭니다. 같은 줄 뒤에 필드가 더 붙는데, 저는 두 가지를 먼저 봅니다. `Created_tmp_disk_tables`가 0이 아니면 임시 테이블이 디스크까지 내려갔다는 뜻이고, `Read_rnd_next`가 크면 테이블을 처음부터 훑었을 가능성이 높습니다. 이 숫자들은 누적값이 아니라 그 문장 하나의 값이라 바로 비교할 수 있습니다. 파일 로그에만 추가되고 테이블 로그에는 영향이 없다는 점만 기억해 둡니다.

파일을 공유하기 전에 한 가지 더 챙깁니다. 로그에는 조건에 들어간 값이 그대로 남습니다. 비밀번호 구문은 서버가 가려 주지만 이메일이나 전화번호로 검색한 조건까지 가려 준다고 기대하면 안 됩니다. 원본을 메신저에 올리기보다 값이 치환된 요약본을 돌려 보는 편이 낫습니다.

## 로그 요약, mysqldumpslow와 pt-query-digest

하루치 로그를 눈으로 읽는 건 불가능합니다. 값만 다르고 모양이 같은 쿼리를 묶어야 보입니다. MySQL에 들어 있는 `mysqldumpslow`가 숫자를 `N`으로, 문자열을 `'S'`로 바꿔 같은 모양끼리 묶어 줍니다.

```bash
# 총 소요 시간이 큰 순서로 10개
mysqldumpslow -s t -t 10 slow.log

# 가장 자주 찍힌 순서로 10개
mysqldumpslow -s c -t 10 slow.log
```

앞의 형식으로 만든 샘플 로그 28건을 첫 번째 명령에 넣으면 이렇게 나옵니다.

```text
Count: 24  Time=1.40s (33s)  Lock=0.00s (0s)  Rows=20.0 (480), shop_app[shop_app]@[10.0.1.25]
  SELECT id, status, total, created_at FROM orders WHERE user_id = N ORDER BY created_at DESC LIMIT N

Count: 1  Time=18.20s (18s)  Lock=0.00s (0s)  Rows=31.0 (31), shop_app[shop_app]@[10.0.1.25]
  SELECT DATE(created_at), SUM(total) FROM orders WHERE created_at >= 'S' GROUP BY DATE(created_at)

Count: 3  Time=2.20s (6s)  Lock=0.00s (0s)  Rows=1.0 (3), shop_app[shop_app]@[10.0.1.25]
  SELECT COUNT(*) FROM products WHERE name LIKE 'S'
```

이 도구는 어떤 기준으로 정렬하느냐에 따라 맨 위에 오는 쿼리가 달라집니다. 옵션을 주지 않으면 평균 시간 순(`-s at`)이라 18초짜리 매출 집계가 맨 위에 올라옵니다. 총 시간 순(`-s t`)으로 바꾸면 한 번에 1.4초인 주문 목록이 1등입니다. 24번 실행되면서 합계 33초를 썼기 때문입니다. 하루 한 번 도는 집계와 사용자가 계속 여는 목록이 있다면 대부분 목록부터 손봅니다. 저는 총 시간 순을 먼저 보고, 평균 시간 순은 타임아웃이 난 요청을 찾을 때 봅니다.

![흩어진 종이를 같은 모양끼리 쌓는 로그 요약 비유 일러스트](/images/tistory/mysql-slow-query-log-setup-analysis/3.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 흩어진 종이를 모양이 같은 것끼리 쌓아 가장 높은 더미를 찾아내는 사람</p>

`mysqldumpslow`로 부족해지면 Percona Toolkit의 `pt-query-digest`로 넘어갑니다. 따로 설치해야 하지만 처음부터 총 실행 시간 순으로 정렬해 줍니다. 맨 위 표에는 전체 응답 시간에서 각 쿼리가 차지하는 비중이 나옵니다.

```bash
# 최근 24시간, 상위 10개만 파일로 저장
pt-query-digest --since 24h --limit 10 slow.log > digest.txt

# 특정 기간만
pt-query-digest --since '2026-12-23 00:00:00' \
                --until '2026-12-24 00:00:00' slow.log > digest-1223.txt
```

표에서는 `Response time`의 비율, `Calls`, `R/Call`, `V/M`을 봅니다. `V/M`은 응답 시간이 얼마나 들쭉날쭉한지를 나타냅니다. 평균은 멀쩡한데 이 값이 크면 어떤 때만 느린 쿼리입니다. 특정 고객이나 특정 조건값에서만 느린지 샘플을 확인합니다. 문서는 운영 서버가 아닌 곳에서 먼저 시험해 보라고 권합니다. 로그 파일만 있으면 되니 저도 개발 장비로 내려받아 돌리는 방식을 권합니다. 기본으로 버전 확인을 위해 외부 서버에 접속하므로, 사내 정책상 곤란하면 `--no-version-check`를 붙입니다.

## 어떤 쿼리를 EXPLAIN으로 넘길까

요약에서 상위 몇 개를 골랐다면 원본 로그에서 실제 값이 들어간 문장을 찾아 `EXPLAIN`을 붙입니다. `N`과 `'S'`로 치환된 문장은 그대로 실행할 수 없고, 조건값에 따라 실행계획이 달라지기도 합니다. 샘플은 가장 느렸던 것과 평범했던 것을 하나씩 고르는 편이 좋습니다.

```sql
EXPLAIN
SELECT id, status, total, created_at
FROM orders
WHERE user_id = 1148
ORDER BY created_at DESC
LIMIT 20;
```

로그에서 이상했던 부분을 실행계획에서 찾아봅니다. `Rows_examined`가 컸다면 `type`이 `ALL`인지, `rows` 추정치가 큰지, `Extra`에 `Using filesort`가 있는지 봅니다. 예시처럼 사용자 조건과 최신순 정렬이 같이 있는 목록이라면 `(user_id, created_at)` 복합 인덱스가 첫 후보입니다. 인덱스가 이미 있는데도 안 타는 경우는 [인덱스를 걸었는데도 쿼리가 느린 이유](/posts/mysql-index-not-used-execution-plan/)에 사례별로 적어 두었습니다. 그 글에 쓴 사례 중 파라미터 타입이 문자열에서 정수로 바뀐 커밋 하나 때문에 풀스캔이 난 일이 있었습니다. SQL만 읽어서는 티가 안 나고, 검사한 행 수를 봐야 이상한 게 보이는 유형입니다.

추정치와 실제가 다른 것 같다면 `EXPLAIN ANALYZE`로 단계별 실제 시간과 행 수를 봅니다. 이건 계획만 보여 주는 게 아니라 쿼리를 정말로 실행합니다. 18초짜리 집계를 운영 DB의 바쁜 시간에 돌리면 부하를 한 번 더 주는 셈이니, 복제본이나 비슷한 크기의 데이터가 있는 환경에서 실행합니다.

![돋보기로 돌아가는 길과 곧은 길을 비교하는 실행계획 비유 일러스트](/images/tistory/mysql-slow-query-log-setup-analysis/4.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 돋보기로 지도를 보며 멀리 돌아가는 길과 곧은 길을 비교하는 사람</p>

## 로그에 안 잡힌다고 빠른 건 아닙니다

로그가 조용한데 화면은 느린 경우가 있습니다. 이때 의심하는 곳은 세 군데입니다.

먼저 짧은 쿼리가 아주 많이 나가는 경우입니다. 5밀리초짜리 쿼리를 300번 부르면 1.5초지만, 한 건씩은 기준에 못 미쳐 하나도 남지 않습니다. 목록 화면이라면 [ORM의 N+1 쿼리](/posts/orm-n-plus-one-query/)부터 확인합니다. 이건 인덱스가 아니라 애플리케이션 코드에서 고칠 문제입니다.

쿼리가 다른 인스턴스에서 실행됐을 수도 있습니다. 조회를 읽기 복제본으로 보내고 있다면 그 복제본의 로그를 봐야 합니다. 원본만 켜 두고 "느린 쿼리가 없다"고 말하는 실수가 나오기 쉽습니다.

마지막으로 쿼리 바깥에서 기다린 시간을 봅니다. 커넥션 풀에서 빈 연결을 기다린 시간은 MySQL이 알 수 없습니다. 매뉴얼에 따르면 처음 잠금을 얻는 데 걸린 시간도 실행 시간에 넣지 않으므로, 애플리케이션에서 잰 시간보다 로그의 시간이 짧을 수 있습니다. 느린 쿼리가 연결을 오래 붙잡아 풀이 마르는 상황은 [RDS Too many connections 대응](/posts/rds-too-many-connections-troubleshooting/)과 이어집니다.

## 슬로우 쿼리 로그에서 다음 행동을 고르는 기준표

요약 결과를 보고 어디부터 손댈지 막막하면 아래 표를 옆에 두고 봅니다. 숫자로 딱 자른 기준이 아니라 어디부터 볼지 정하는 용도입니다.

| 로그에서 보이는 모습 | 먼저 의심할 것 | 다음 행동 |
|---|---|---|
| 총 시간 상위, 검사 행이 결과 행보다 훨씬 많음 | 인덱스 없음, 인덱스를 못 타는 조건 | `EXPLAIN`으로 넘긴다. 최우선 |
| 검사 행과 결과 행이 둘 다 많음 | 한 번에 너무 많이 가져오는 화면 | 페이지 나누기, 필요한 컬럼만 조회 |
| 집계 쿼리가 하루 몇 번, 한 번에 오래 | 원래 많이 읽는 작업 | 실행 시간대 이동, 미리 집계한 테이블 검토 |
| `Lock_time`이 큼 | 긴 트랜잭션, 잠금 경합 | 잠금을 쥔 쪽을 찾는다. 인덱스는 그다음 |
| 평소엔 빠르고 특정 시간에만 여러 쿼리가 함께 느림 | 백업, 배치, 서버 부하 | 같은 시각의 작업과 CPU·I/O 지표를 맞춰 본다 |
| 백업 시간대에만 찍히는 테이블 전체 조회 | `mysqldump` 백업 | 고칠 대상이 아니다. 백업 세션의 기준 시간을 올려 로그에서 뺀다 |

마지막 줄은 매뉴얼에도 나오는 이야기입니다. `mysqldump`는 테이블 전체를 스캔해 기준을 쉽게 넘습니다. `--mysqld-long-query-time` 옵션으로 그 세션의 값만 높여 로그에서 뺄 수 있습니다.

인덱스를 추가하기로 했다면 [SQL 인덱스를 언제 걸어야 하는지](/posts/sql-index-when-to-add/)에서 쓰기 비용까지 따져 본 뒤 적용합니다. 고친 다음 날 같은 명령을 한 번 더 돌립니다. 상위 목록에서 그 쿼리가 내려갔는지, 대신 무엇이 올라왔는지까지 봐야 한 건이 끝납니다. 전후를 비교할 때는 `long_query_time`과 시간대를 똑같이 맞춥니다. 기준을 1초에서 0.5초로 내린 날과 비교하면 쿼리가 나빠지지 않았어도 건수가 늘어납니다. 월요일 오전과 일요일 새벽을 비교해도 마찬가지입니다. 총 시간과 실행 횟수, 검사한 행 수를 같이 적어 두면 빨라진 것인지 그날 덜 불린 것인지 구분할 수 있습니다.

다시 "어떤 쿼리 때문이에요?"라는 질문을 받으면 어제 자 요약 파일을 열어 답하면 됩니다.

## 참고한 문서

- [MySQL 8.4 Reference Manual — The Slow Query Log](https://dev.mysql.com/doc/refman/8.4/en/slow-query-log.html)
- [MySQL 8.4 Reference Manual — Server System Variables](https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html)
- [MySQL 8.4 Reference Manual — SET Syntax for Variable Assignment](https://dev.mysql.com/doc/refman/8.4/en/set-variable.html)
- [MySQL 8.4 Reference Manual — mysqldumpslow](https://dev.mysql.com/doc/refman/8.4/en/mysqldumpslow.html)
- [MySQL 8.4 Reference Manual — Server Log Maintenance](https://dev.mysql.com/doc/refman/8.4/en/log-file-maintenance.html)
- [MySQL 8.4 Reference Manual — FLUSH Statement](https://dev.mysql.com/doc/refman/8.4/en/flush.html)
- [MySQL 8.4 Reference Manual — Server Status Variables](https://dev.mysql.com/doc/refman/8.4/en/server-status-variables.html)
- [MySQL 8.4 Reference Manual — EXPLAIN Statement](https://dev.mysql.com/doc/refman/8.4/en/explain.html)
- [Amazon RDS User Guide — Overview of RDS for MySQL database logs](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_LogAccess.MySQL.LogFileSize.html)
- [Amazon RDS User Guide — Sending MySQL log output to tables](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Appendix.MySQL.CommonDBATasks.Logs.html)
- [Amazon RDS User Guide — Associating a DB parameter group with a DB instance](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithParamGroups.Associating.html)
- [Percona Toolkit Documentation — pt-query-digest](https://docs.percona.com/percona-toolkit/pt-query-digest.html)
