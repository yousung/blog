---
title: "RDS MySQL 8.0 연장 지원 요금 계산과 8.4 업그레이드, 직접 올릴까 블루/그린으로 갈까"
slug: "rds-mysql-8-0-extended-support-upgrade-8-4"
author: "감성개발자"
date: "2026-12-25"
summary: "RDS MySQL 8.0은 2026년 8월 1일부터 연장 지원 요금이 붙습니다. 서울 리전 vCPU 단가로 월 요금을 계산하는 법, 대상 인스턴스를 찾는 명령, 8.4 업그레이드 전에 볼 호환성, 직접 업그레이드와 블루/그린 배포를 고르는 기준을 AWS 공식 문서로 확인했습니다."
oneLineSummary: "작은 인스턴스일수록 연장 지원 요금이 본체보다 비쌉니다. 지울 DB부터 지우고, 남은 8.0은 스냅샷으로 먼저 올려 보세요."
tags: ["AWS", "RDS", "MySQL", "데이터베이스", "체크리스트"]
status: "published"
---

RDS에 올려 둔 MySQL 8.0은 지원이 끝나도 멈추지 않습니다. AWS가 알아서 8.4로 올려 주지도 않습니다. 기본 설정 그대로라면 아무 일도 없었던 것처럼 계속 돌고, 청구서에만 줄이 하나 늘어납니다. RDS MySQL 8.0 연장 지원 요금입니다. 표준 지원은 2026년 7월 31일에 끝났고, 요금은 8월 1일부터 붙기 시작했습니다. 장애도 경고창도 없으니 연말 결산을 하다가 처음 알게 되기 쉬운 비용입니다.

작은 인스턴스일수록 이 요금이 아프게 들어옵니다. 서울 리전 단가로 계산해 보면 연장 지원 요금이 DB 인스턴스 요금보다 큰 경우도 나옵니다. 그래서 이 글은 순서를 이렇게 잡았습니다. 우리 계정이 해당되는지 확인하고, 얼마가 나가는지 계산하고, 8.4로 올리기 전에 볼 호환성을 훑은 다음, 직접 업그레이드와 블루/그린 배포 중 하나를 고릅니다. 날짜와 단가, 명령어는 2026년 12월 25일에 AWS와 MySQL 공식 문서를 열어 확인했습니다. 계산 예시는 공개 단가로 셈한 값이고, 제가 운영하는 서비스의 청구 금액이 아닙니다.

![RDS MySQL 8.0 데이터베이스에서 연장 지원 요금이 동전처럼 빠져나가는 비유 일러스트](/images/tistory/rds-mysql-8-0-extended-support-upgrade-8-4/1.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 오래된 데이터베이스 옆에서 모래시계가 흐르고 동전이 조금씩 빠져나가는 모습을 보는 개발자</p>

## RDS MySQL 8.0 연장 지원, 언제부터 얼마가 붙나

연장 지원(Extended Support)은 커뮤니티 지원이 끝난 메이저 버전을 최대 3년 더 쓸 수 있게 해 주는 유료 서비스입니다. 그동안 AWS가 심각도 높은 보안 취약점과 치명적인 버그의 패치를 만들어 줍니다. 버전별 날짜는 이렇습니다.

| 버전 | 표준 지원 종료 | 1년차 요금 시작 | 3년차 요금 시작 | 연장 지원 종료 |
|---|---|---|---|---|
| MySQL 5.7 | 2024-02-29 | 2024-03-01 | 2026-03-01 | 2029-06-30 |
| MySQL 8.0 | 2026-07-31 | 2026-08-01 | 2028-08-01 | 2029-07-31 |
| MySQL 8.4 | 2029-07-31 | 2029-08-01 | 2031-08-01 | 2032-07-31 |

요금을 계산할 때는 인스턴스 크기 대신 vCPU 수에 시간을 곱합니다. AWS가 공개하는 가격 파일에서 서울 리전 MySQL 8.0 단가는 1·2년차가 vCPU당 시간당 0.12달러, 3년차가 0.24달러입니다. 요금 안내 페이지의 예시에 나오는 0.10달러는 미국 동부 기준이니 그대로 가져다 쓰면 적게 잡힙니다.

한 달을 730시간으로 잡고 단일 AZ 온디맨드 요금과 나란히 놓아 봤습니다.

| 인스턴스(vCPU) | 인스턴스 요금/월 | 연장 지원 요금/월 | 인스턴스 요금 대비 |
|---|---|---|---|
| db.t4g.micro (2) | 18.25달러 | 175.20달러 | 약 9.6배 |
| db.t4g.medium (2) | 74.46달러 | 175.20달러 | 약 2.4배 |
| db.m7g.large (2) | 171.11달러 | 175.20달러 | 약 1.0배 |
| db.r7g.xlarge (4) | 418.87달러 | 350.40달러 | 약 0.8배 |

세금과 스토리지는 뺀 값입니다. 가장 작은 db.t4g.micro도 vCPU가 2개라 db.m7g.large와 똑같은 금액을 냅니다. "개발 DB라 작은 거 하나 띄워 놨어요" 하는 경우에 오히려 운영 DB보다 연장 지원 요금의 비중이 훨씬 큽니다. db.m7g.large 한 대를 8월 1일부터 12월 31일까지 켜 뒀다면 연장 지원 요금만 약 881달러입니다.

빠뜨리기 쉬운 조건도 세 가지 있습니다.

- **다중 AZ의 대기 인스턴스에도 붙습니다.** 대기 1개 구성이면 위 표의 연장 지원 요금이 두 배가 됩니다.
- **읽기 전용 복제본에도 붙습니다.** 복제본도 8.0으로 돌고 있으면 한 대씩 따로 셉니다.
- **예약 인스턴스 할인이 적용되지 않습니다.** 인스턴스를 약정으로 싸게 샀더라도 이 금액은 그대로입니다.

![본체와 대기 인스턴스와 복제본에 계량기가 따로 달린 일러스트](/images/tistory/rds-mysql-8-0-extended-support-upgrade-8-4/2.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 본체와 대기 인스턴스, 복제본에 각각 계량기가 달려 따로 돌아가는 모습</p>

## 우리 계정이 해당되는지 확인하는 명령

콘솔 목록을 눈으로 훑는 것보다 명령 한 번이 빠릅니다. 리전마다 따로 실행해야 합니다.

```bash
aws rds describe-db-instances \
  --region ap-northeast-2 \
  --query "DBInstances[?Engine=='mysql'].[DBInstanceIdentifier,EngineVersion,DBInstanceClass,MultiAZ,EngineLifecycleSupport]" \
  --output table
```

두 번째 열이 `8.0`으로 시작하면 지금 요금이 나가는 인스턴스입니다. 마지막 열의 `open-source-rds-extended-support`는 연장 지원에 등록됐다는 뜻이지 과금 중이라는 뜻이 아닙니다. 8.4 인스턴스에도 똑같이 표시될 수 있습니다. 과금 여부는 버전으로 판단합니다.

이미 나간 금액을 보려면 Cost Explorer에서 서비스를 RDS로 좁힌 뒤 사용 유형별로 묶으면 됩니다. 가격 파일에 적힌 서울 리전의 사용 유형 이름은 `APN2-ExtendedSupport:Yr1-Yr2:MySQL8.0`입니다. `ExtendedSupport`로 검색하면 5.7이나 PostgreSQL에서 나가는 것도 같이 걸립니다. 매일 일정하게 나가는 요금이라 한 번 붙기 시작하면 "평소 지출"처럼 보입니다. [비용 이상 알림](/posts/aws-cost-anomaly-detection-budgets-alerts/)을 걸어 둔 계정이라도 8월에 온 알림을 놓쳤다면 지금은 조용할 수 있습니다.

## 연장 지원을 끄면 요금만 사라질까

설정 이름만 보면 끄기만 하면 될 것 같습니다. `modify-db-instance`에 `--engine-lifecycle-support open-source-rds-extended-support-disabled`를 주면 되니까요. 그런데 표준 지원이 이미 끝난 8.0 인스턴스에서 이 값을 바꾸는 건 요금 해지가 아니라 **메이저 업그레이드 신청**에 가깝습니다. AWS 문서에 따르면 RDS가 표준 지원 중인 상위 메이저 버전으로 필수 업그레이드를 잡고, 이 작업은 곧바로 시작될 수 있습니다. 메이저 업그레이드에는 다운타임이 따라옵니다.

사전 검사에 걸려 실패하면 원래 버전으로 되돌아오고, 설정도 연장 지원으로 다시 바뀌며, 요금도 계속 붙습니다. RDS가 재시도하지는 않습니다. 업무 시간에 요금 좀 아껴 보겠다고 누를 버튼이 아닙니다. 요금을 끊는 방법은 두 가지뿐입니다. 표준 지원 중인 버전으로 올리거나, 쓰지 않는 DB라면 지우는 겁니다.

저라면 목록을 뽑은 날 지울 것부터 고르겠습니다. 끝난 프로젝트의 DB, 아무도 접속하지 않는 스테이징은 업그레이드할 이유가 없습니다. DB 스냅샷에는 연장 지원 요금이 붙지 않으니 마지막 스냅샷을 남기고 인스턴스를 정리하면 됩니다. 나중에 그 스냅샷을 8.0으로 복원하면 그때부터 다시 과금됩니다. 안 쓰는 리소스를 가려내는 방법은 [AWS 비용 절감 실전 가이드](/posts/aws-cost-optimization-checklist/)에 따로 적어 두었습니다.

## 8.4로 올릴까, 바로 9.7로 갈까

RDS에는 2026년 11월부터 MySQL 9.7도 올라와 있습니다. 표준 지원이 2031년 7월 31일까지라 기왕 하는 김에 9.7까지 가고 싶어집니다. 하지만 8.0에서 9.7로 한 번에 가는 길은 없습니다. 8.4를 거쳐야 합니다.

저라면 일단 8.4에서 멈추겠습니다. 연장 지원 요금은 8.4로 올리는 순간 끝나고, 8.4의 표준 지원은 2029년 7월까지 남아 있습니다. 9.7에서는 `mysql_native_password` 인증이 아예 빠져서 이 방식을 쓰는 계정이 하나라도 있으면 업그레이드가 막힙니다. TLS 연결도 기본으로 요구합니다. 계정과 접속 설정은 8.4에서 천천히 손보고 9.7은 다음 프로젝트로 미뤄 두면, 한꺼번에 바꿀 일이 줄어듭니다.

## 업그레이드 전에 확인할 호환성 다섯 가지

RDS는 업그레이드를 시작할 때 사전 검사를 돌립니다. 건너뛸 수 없고, 호환되지 않는 항목이 있으면 업그레이드를 막고 `PrePatchCompatibility.log`에 이유를 적어 줍니다. 다만 이 검사는 DB 안에 있는 것만 봅니다. 애플리케이션 코드에 박힌 쿼리나 드라이버 버전은 직접 확인해야 합니다.

![8.4 업그레이드 전 호환성 검사를 열쇠와 부품 점검으로 비유한 일러스트](/images/tistory/rds-mysql-8-0-extended-support-upgrade-8-4/3.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 새 기계에 넣기 전에 열쇠와 부품이 맞는지 돋보기로 확인하는 사람</p>

### 1. 인증 플러그인과 드라이버

8.4의 기본 인증은 `caching_sha2_password`입니다. 직접 설치한 MySQL 8.4에서는 `mysql_native_password`가 기본으로 꺼져 있지만, RDS 8.4에서는 켜져 있습니다. 기존 계정이 업그레이드 직후 전부 접속 불가가 되는 상황은 피할 수 있다는 뜻입니다. 신경 쓸 건 업그레이드 뒤에 **새로 만드는 계정**입니다. 별도로 지정하지 않으면 새 방식으로 만들어지는데, 오래된 드라이버는 이 방식을 모릅니다. PHP 매뉴얼은 7.4.4부터 완전히 지원한다고 적고 있습니다. 우선 옛 방식을 쓰는 계정부터 뽑아 둡니다.

```sql
SELECT user, host, plugin
FROM mysql.user
WHERE plugin = 'mysql_native_password';
```

### 2. 새로 예약어가 된 이름

8.4에서는 `QUALIFY`와 `TABLESAMPLE`이 예약어입니다. `MANUAL`과 `PARALLEL`은 조금 헷갈립니다. 8.4 초기에는 예약어였다가 8.4.11부터 풀렸습니다. 올릴 버전이 8.4.10 이하라면 네 단어를 모두, 8.4.11 이상이라면 앞의 두 단어를 신경 쓰면 됩니다. 이런 이름의 컬럼을 백틱 없이 쓴 쿼리는 문법 오류를 냅니다. Laravel 쿼리 빌더처럼 이름을 백틱으로 감싸 주는 도구를 쓰더라도 `DB::raw()`로 직접 적은 부분은 따로 찾아봐야 합니다. 검색은 네 단어로 해 두는 편이 마음 편합니다.

```sql
SELECT table_schema, table_name, column_name
FROM information_schema.columns
WHERE UPPER(column_name) IN ('MANUAL', 'PARALLEL', 'QUALIFY', 'TABLESAMPLE')
  AND table_schema NOT IN
      ('mysql', 'sys', 'information_schema', 'performance_schema');
```

### 3. 사라진 복제 명령

`SHOW MASTER STATUS`는 `SHOW BINARY LOG STATUS`로, `SHOW SLAVE STATUS`는 `SHOW REPLICA STATUS`로 바뀌었습니다. 옛 이름을 쓰면 이제 문법 오류가 납니다. 서비스 코드에는 잘 없어도 모니터링 스크립트, 백업 도구, 변경 데이터를 읽어 가는 연동 프로그램에는 남아 있을 수 있습니다. 저장소에서 `MASTER`와 `SLAVE`를 한 번 검색하고, 외부 도구는 8.4 지원 버전인지 릴리스 노트를 봅니다.

### 4. 고유하지 않은 키를 가리키는 외래 키

8.4는 고유 키가 아닌 컬럼이나 키의 일부만 참조하는 외래 키를 기본으로 거부합니다. 이미 있는 외래 키 때문에 업그레이드가 막히지는 않고 경고만 남습니다. 대신 빈 DB에 마이그레이션을 처음부터 돌리는 CI나 신규 환경에서 테이블 생성이 실패할 수 있습니다. 운영은 멀쩡한데 테스트만 깨지는 모양이라 원인을 엉뚱한 데서 찾기 쉽습니다.

### 5. 파라미터 그룹과 바뀐 기본값

8.0용 사용자 지정 파라미터 그룹은 8.4에 그대로 붙일 수 없어 `mysql8.4` 계열로 새로 만들어야 합니다. 이때 옛 값을 기계적으로 옮기지 않는 게 좋습니다. RDS 8.4에서는 `innodb_log_file_size`가 없어졌고, 이제는 `innodb_redo_log_capacity`를 씁니다. MySQL 자체의 기본값도 여럿 달라졌습니다. `innodb_adaptive_hash_index`는 ON에서 OFF로, `innodb_change_buffering`은 all에서 none으로 바뀌었습니다. 예전에 이유가 있어 바꾼 값만 골라 옮기고, 이유를 모르는 값은 새 기본값으로 시험해 봅니다.

## 스냅샷으로 먼저 한 번 올려 봅니다

운영 DB를 건드리기 전에 사본으로 업그레이드를 끝까지 해 봅니다. 스냅샷에서 복원한 인스턴스를 8.4로 올리면 사전 검사에서 뭐가 걸리는지, 작업에 시간이 얼마나 드는지 대략 알 수 있습니다.

```bash
# 1) 8.0에서 갈 수 있는 버전 확인 (지금 쓰는 버전을 넣는다)
aws rds describe-db-engine-versions \
  --engine mysql --engine-version 8.0.46 \
  --query "DBEngineVersions[*].ValidUpgradeTarget[*].EngineVersion" \
  --output text

# 2) 8.4용 파라미터 그룹
aws rds create-db-parameter-group \
  --db-parameter-group-name my-mysql84-params \
  --db-parameter-group-family mysql8.4 \
  --description "MySQL 8.4 params"

# 3) 스냅샷을 테스트 인스턴스로 복원
aws rds restore-db-instance-from-db-snapshot \
  --db-instance-identifier my-db-84test \
  --db-snapshot-identifier my-db-before-84

# 4) 복원이 끝나면 테스트 인스턴스만 8.4로 업그레이드
aws rds modify-db-instance \
  --db-instance-identifier my-db-84test \
  --engine-version 8.4.13 \
  --db-parameter-group-name my-mysql84-params \
  --allow-major-version-upgrade \
  --apply-immediately
```

4번에 적은 버전은 1번 결과에 나온 값으로 바꿉니다. 복원 직후에는 데이터 블록을 아직 스토리지로 불러오는 중이라 첫 조회가 느릴 수 있습니다. 여기서 잰 쿼리 시간을 8.4의 성능으로 오해하지 않도록 같은 쿼리를 여러 번 돌려 봅니다. 테스트 인스턴스도 8.0으로 떠 있는 동안에는 연장 지원 요금 대상이니, 확인이 끝나면 바로 지웁니다.

테스트 서버의 애플리케이션을 이 DB에 붙여 로그인, 결제, 목록 조회, 배치처럼 중요한 흐름을 한 바퀴 돌립니다. 그다음에는 [슬로우 쿼리 로그](/posts/mysql-slow-query-log-setup-analysis/)에서 뽑아 둔 상위 쿼리의 `EXPLAIN`을 8.0과 비교합니다. 메이저 업그레이드에서 겁나는 건 에러보다 조용히 바뀐 실행계획입니다. 운영 로그를 `TABLE`로 쌓고 있다면 미리 내려받아 둡니다. RDS는 메이저 업그레이드 중에 `slow_log`와 `general_log` 테이블을 비웁니다.

## 직접 업그레이드와 블루/그린 배포, 무엇을 고를까

직접 업그레이드는 쓰고 있는 인스턴스를 그 자리에서 올리는 방식입니다. AWS 문서는 MySQL 메이저 업그레이드가 보통 10분 정도 걸린다고 안내하지만, 인스턴스 크기나 상태에 따라 더 길어질 수 있습니다. 다중 AZ라고 무중단이 되지도 않습니다. 본체와 대기 인스턴스를 동시에 올리기 때문에 끝날 때까지 접속할 수 없습니다. 읽기 복제본이 있으면 복제본부터 올려야 합니다.

블루/그린 배포에서는 운영 환경을 복사해 8.4로 돌아가는 그린 환경을 만들어 둡니다. 복제로 운영 쪽 변경분을 따라잡게 하고, 준비가 되면 그린으로 전환합니다. 전환 다운타임은 보통 1분 미만이고 엔드포인트 이름도 그대로라 애플리케이션 설정을 바꿀 필요가 없습니다.

| 상황 | 고를 방식 | 이유 |
|---|---|---|
| 개발·스테이징, 새벽에 30분 멈춰도 되는 내부 도구 | 직접 업그레이드 | 절차가 짧고 추가 인스턴스 비용이 없다 |
| 사용자가 늘 접속하는 운영 DB | 블루/그린 | 전환 전에 8.4로 충분히 시험하고, 멈추는 시간도 짧다 |
| 마스터 암호를 Secrets Manager로 관리 중 | 직접 업그레이드 또는 관리 방식 변경 후 블루/그린 | 블루/그린이 이 기능을 지원하지 않는다 |
| 사용자 지정 옵션 그룹 사용 | 같은 버전으로 그린 생성 후 그린만 업그레이드 | 생성할 때 메이저 버전을 지정할 수 없다 |
| 교차 리전 복제본, 계단식 복제본 있음 | 직접 업그레이드 또는 구성 정리 후 진행 | 블루/그린이 지원하지 않는 구성이다 |

```bash
# 그린 환경을 8.4로 생성 (자동 백업이 켜져 있어야 한다)
aws rds create-blue-green-deployment \
  --blue-green-deployment-name my-db-to-84 \
  --source arn:aws:rds:ap-northeast-2:123456789012:db:my-db \
  --target-engine-version 8.4.13 \
  --target-db-parameter-group-name my-mysql84-params

# 검증이 끝난 뒤 전환. 300초 안에 못 끝내면 원래대로 되돌린다
aws rds switchover-blue-green-deployment \
  --blue-green-deployment-identifier bgd-확인한-식별자 \
  --switchover-timeout 300
```

그린 환경은 시험하는 동안에도 읽기 전용으로 둡니다. 여기에 쓰기를 하면 복제가 충돌하거나 시험 데이터가 운영에 섞일 수 있습니다. 전환 직전에는 `ReplicaLag`가 0에 가까운지, 오래 걸리는 쓰기나 `ALTER TABLE`이 돌고 있지 않은지 봅니다.

![블루/그린 배포 전환을 선로 바꾸기에 비유한 일러스트](/images/tistory/rds-mysql-8-0-extended-support-upgrade-8-4/4.jpg)

<p style="font-size:13px;color:#888;text-align:center;">일러스트: 파란 선로에서 초록 선로로 열차를 옮기고, 옛 객차는 파란 선로에 남겨 둔 모습</p>

## 전환한 다음 날까지가 작업입니다

전환하면 접속이 모두 끊겼다가 다시 맺어집니다. 커넥션 풀이 끊긴 연결을 버리고 새로 붙는지, DNS를 오래 캐시하지 않는지 확인합니다. AWS는 DNS 캐시를 5초보다 길게 잡지 말라고 안내합니다. 길게 잡혀 있으면 앱이 옛 DB에 계속 쓰려고 합니다. 재접속이 한꺼번에 몰리는 상황이 걱정된다면 [RDS 커넥션 고갈](/posts/rds-too-many-connections-troubleshooting/) 글에서 다룬 연결 수 계산을 먼저 해 둡니다.

권한도 확인해야 합니다. 전환 뒤의 운영 DB는 이름만 같을 뿐 리소스 ID가 다른 인스턴스입니다. IAM 데이터베이스 인증을 쓰거나 IAM 정책에 리소스 ID를 적어 두었다면 그린 쪽 ID를 미리 추가합니다. 인스턴스에 연결해 둔 IAM 역할도 그린 환경으로 자동 복사되지 않으니 다시 연결해야 합니다. 전환 뒤에 다른 AWS 서비스와의 연동만 실패한다면 저는 여기부터 봅니다.

되돌리기는 생각보다 까다롭습니다. 직접 업그레이드는 완료된 뒤 이전 버전으로 내릴 수 없고, 업그레이드 전 스냅샷을 새 인스턴스로 복원하는 방법만 남습니다. 이 스냅샷은 백업 보존 기간이 0보다 커야 자동으로 만들어집니다. 블루/그린은 옛 8.0이 남아 있어 안심이 되지만, 전환 시점에 둘 사이의 복제가 멈춥니다. 전환 뒤에 들어온 주문은 옛 DB에 없습니다. 돌아갈 결심은 쓰기가 많이 쌓이기 전에 해야 하고, 누가 어떤 증상을 보면 결정할지 미리 정해 두는 편이 낫습니다.

비용은 전환한 뒤에도 한 번 더 봐야 합니다. 전환하고 나면 옛 인스턴스가 `my-db-old1` 같은 이름으로 계속 켜져 있습니다. 버전은 여전히 8.0이라 인스턴스 요금과 연장 지원 요금이 함께 나갑니다. 그렇다고 당일에 지우기도 애매합니다. 새 운영 DB의 특정 시점 복구는 그린 환경을 만든 시각 이후로만 가능해서, 그 이전으로 돌아가려면 옛 인스턴스의 백업이 필요합니다. 복구해야 할 기간만큼만 남기고, 삭제 날짜를 달력에 적어 둡니다.

## 자주 헷갈리는 질문

### 마이너 버전 자동 업그레이드를 꺼 뒀는데 버전이 바뀌었습니다

표준 지원이 끝나면 RDS는 연장 지원 대상 마이너 버전으로 올립니다. 자동 업그레이드를 꺼 둔 인스턴스도 마찬가지입니다. 8.0 안에서의 변경이고 8.4로 올라간 것은 아닙니다.

### 그냥 요금을 내고 버티는 건 틀린 선택인가요

그렇지는 않습니다. 곧 종료할 서비스이거나, 외부 솔루션이 8.4를 아직 지원하지 않는다면 돈으로 시간을 사는 게 맞을 수 있습니다. 이 경우에는 한 달 요금과 끝낼 날짜를 문서에 적어 둡니다. 2028년 8월 1일부터는 단가가 두 배가 되니 그 전을 마지노선으로 봅니다.

### 5.7이 아직 남아 있습니다

5.7은 이미 3년차 단가입니다. 서울 리전 기준 vCPU당 시간당 0.24달러로 8.0의 두 배입니다. 8.0을 거쳐 8.4로 두 단계에 걸쳐 올려야 합니다. 8.0에서 멈추면 단가가 절반으로 줄지만 요금은 계속 나갑니다. 8.0과 5.7이 섞여 있다면 저는 5.7부터 일정을 잡겠습니다.

오늘 할 일은 하나면 됩니다. 위의 `describe-db-instances` 명령을 돌려 8.0으로 시작하는 줄이 몇 개인지 세어 보세요. 줄마다 vCPU 수에 0.12달러와 730시간을 곱하고(다중 AZ는 두 배) 모두 더하면 업그레이드를 미루는 데 한 달에 얼마가 드는지 나옵니다.

## 참고한 공식 문서

- [Amazon RDS User Guide — MySQL on Amazon RDS versions](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/MySQL.Concepts.VersionMgmt.html)
- [Amazon RDS User Guide — Overview of Amazon RDS Extended Support](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/extended-support-overview.html)
- [Amazon RDS User Guide — Amazon RDS Extended Support charges](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/extended-support-charges.html)
- [Amazon RDS for MySQL 요금](https://aws.amazon.com/rds/mysql/pricing/)
- [AWS Price List — Amazon RDS 서울 리전 가격 파일(CSV)](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/ap-northeast-2/index.csv)
- [Amazon RDS User Guide — Major version upgrades for RDS for MySQL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_UpgradeDBInstance.MySQL.Major.html)
- [Amazon RDS User Guide — MySQL feature support on Amazon RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/MySQL.Concepts.FeatureSupport.html)
- [Amazon RDS User Guide — Known issues and limitations for RDS for MySQL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/MySQL.KnownIssuesAndLimitations.html)
- [Amazon RDS User Guide — Overview of Amazon RDS Blue/Green Deployments](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-overview.html)
- [Amazon RDS User Guide — Limitations and considerations for blue/green deployments](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-considerations.html)
- [Amazon RDS User Guide — Switching a blue/green deployment](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-switching.html)
- [MySQL 8.4 Reference Manual — Keywords and Reserved Words](https://dev.mysql.com/doc/refman/8.4/en/keywords.html)
- [MySQL 8.4 Reference Manual — What Is New in MySQL 8.4 since MySQL 8.0](https://dev.mysql.com/doc/refman/8.4/en/mysql-nutshell.html)
- [MySQL 8.4 Reference Manual — Changes in MySQL 8.4](https://dev.mysql.com/doc/refman/8.4/en/upgrading-from-previous-series.html)
- [PHP Manual — MySQL PDO Driver](https://www.php.net/manual/en/ref.pdo-mysql.php)
