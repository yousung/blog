---
title: "JWT iss aud 검증, 서명만 확인하면 생기는 구멍과 Node.js·Laravel 검증 코드"
slug: "jwt-iss-aud-claim-validation"
author: "감성개발자"
date: "2026-12-08"
summary: "JWT 서명 검증을 통과했다고 그 토큰이 우리 서비스용이라는 뜻은 아닙니다. RFC 7519가 정의한 iss·aud·exp·nbf 클레임의 의미, 같은 인증 서버가 여러 API에 토큰을 내줄 때 aud가 막아 주는 토큰 바꿔치기, 시계 오차 허용 범위를 잡는 법을 Node.js jose와 PHP(firebase/php-jwt, lcobucci/jwt) 코드로 직접 돌려 보며 짚습니다."
oneLineSummary: "서명은 누가 만들었는지만 알려 주고, 이 토큰이 나에게 온 게 맞는지는 iss와 aud를 비교해야 압니다."
tags: ["인증", "보안", "Node.js", "Laravel", "백엔드"]
status: "published"
---

이런 요청 하나를 떠올려 보겠습니다. 로그만 보면 깨끗합니다. 서명 검증 성공, 만료 시간도 넉넉히 남은 토큰, 사용자 ID도 정상. 그런데 그 토큰은 원래 정산 API에 쓰라고 발급된 것이고, 요청은 주문 API로 들어와 있습니다. 두 API가 같은 인증 서버의 같은 키로 서명된 토큰을 받고 있다면, 주문 API 입장에서는 "우리 인증 서버가 만든 진짜 토큰"이라는 것 말고는 아무것도 따지지 않은 셈입니다. 그리고 이 요청은 통과합니다.

JWT를 처음 붙일 때 가장 흔히 빠지는 부분이 여기입니다. 라이브러리의 `verify` 함수가 에러 없이 돌아오면 검증이 끝났다고 생각하기 쉽습니다. 하지만 기본 설정의 `verify`가 보장하는 건 대개 **서명이 맞고, 들어 있는 시간 값이 지나지 않았다**는 것까지입니다. **누가 발급했는지(iss), 누구에게 쓰라고 발급했는지(aud)는 내가 기대값을 넘겨 줘야 비로소 검사합니다.**

이 글에서는 JWT iss aud 검증을 왜 따로 챙겨야 하는지, 표준 문서가 각 클레임을 어떻게 정의하는지, 그리고 Node.js의 `jose`와 PHP의 `firebase/php-jwt`, `lcobucci/jwt`로 실제 검증 코드를 어떻게 쓰는지 순서대로 보겠습니다. 코드 예시는 이 글을 쓰면서 jose 6.3.0, firebase/php-jwt 7.2.2, lcobucci/jwt 5.7.0에서 직접 실행해 결과를 확인했습니다.

![봉인만 확인하는 문지기에게 다른 건물용 표를 내미는 장면 일러스트](/images/tistory/jwt-iss-aud-claim-validation/1.jpg)

*일러스트: 봉인(서명)이 진짜인지만 보고, 어느 건물에 쓰라는 표인지는 보지 않는 문지기*

## 서명 검증과 클레임 검증은 다른 질문에 답합니다

JWT 검증을 한 덩어리로 생각하면 헷갈립니다. 실제로는 서로 다른 질문 두 개를 묻고 있습니다.

| 단계 | 묻는 질문 | 실패하면 |
| --- | --- | --- |
| 서명 검증 | 이 토큰을 내가 믿는 키의 주인이 만들었고, 중간에 바뀌지 않았나? | 위조·변조된 토큰 |
| 클레임 검증 | 이 토큰이 지금, 여기서, 이 용도로 쓰여도 되나? | 진짜지만 잘못 쓰인 토큰 |

서명 검증은 첫 번째 질문에만 답합니다. 정산 API용으로 정상 발급된 토큰은 서명 기준으로 완벽하게 진짜입니다. 문제는 그 진짜 토큰이 엉뚱한 곳에 도착했을 때입니다. 그래서 RFC 8725(JWT 보안 모범 사례, BCP 225)는 이 상황을 따로 "바꿔치기 공격(Substitution Attacks)"이라고 부릅니다. 한 수신자에게 정당하게 전달된 토큰을, 그 수신자가 다른 수신자에게 들고 가서 접근을 얻으려는 공격입니다. 표준이 예로 드는 것도 OAuth 액세스 토큰을 받은 보호 자원이 같은 토큰을 다른 보호 자원에 내미는 경우입니다.

이 공격에는 공격자가 키를 훔칠 필요가 없습니다. 토큰 하나만 손에 넣으면 됩니다. 사내 API끼리 토큰을 그대로 전달하는 구조라면, 중간 서비스 하나가 털리는 순간 그 서비스가 받은 토큰으로 다른 서비스까지 두드릴 수 있습니다.

내가 코드 리뷰에서 JWT 미들웨어를 볼 때 가장 먼저 찾는 것도 이 부분입니다. 서명 알고리즘이나 키 관리는 대개 공들여 짜여 있는데, 검증 옵션 객체가 비어 있거나 아예 넘기지 않는 경우가 꽤 많습니다.

## RFC 7519가 정의한 iss·aud·exp·nbf

먼저 표준이 각 클레임을 어떻게 정의하는지 짚고 가겠습니다. RFC 7519 4.1절의 등록 클레임 가운데 검증에 직접 쓰는 네 가지입니다.

| 클레임 | 의미 | 표준이 정한 처리 |
| --- | --- | --- |
| `iss` (Issuer) | 토큰을 발급한 주체 | 대소문자를 구분하는 문자열. 처리 방식은 애플리케이션이 정함 |
| `aud` (Audience) | 토큰을 받기로 된 수신자 | 처리하는 쪽은 aud 안의 값 중 하나로 자신을 식별해야 하며, aud가 있는데 자신이 없으면 **반드시 거부** |
| `exp` (Expiration Time) | 만료 시각 | 현재 시각이 exp **이전**이어야 처리 가능. 몇 분 이내의 작은 여유 허용 가능 |
| `nbf` (Not Before) | 사용 시작 시각 | 현재 시각이 nbf **이후이거나 같아야** 처리 가능. 같은 여유 허용 가능 |

몇 가지 눈여겨볼 점이 있습니다.

`aud`는 보통 문자열 배열이고, 수신자가 하나일 때만 문자열 하나로 쓸 수 있습니다. 그래서 검증 코드는 두 형태를 다 받아야 합니다. 문자열 비교만 해 놓으면 배열로 온 토큰을 전부 거부하거나, 반대로 배열을 문자열로 바꿔 부분 일치를 하다가 엉뚱한 값을 통과시킬 수 있습니다.

`exp`와 `nbf`는 NumericDate, 즉 1970-01-01T00:00:00Z부터 센 초 단위 숫자입니다. 밀리초를 넣는 실수를 하면 만료가 수만 년 뒤로 밀립니다. 발급 코드에서 `Date.now()`를 그대로 넣지 않았는지 한 번은 확인할 만합니다.

그리고 RFC 7519는 이 클레임들을 모두 "OPTIONAL"로 둡니다. 표준 자체는 exp가 없는 토큰도 허용한다는 뜻입니다. 대신 RFC 8725 3.9절이 조건을 붙입니다. **같은 발급자가 둘 이상의 수신자를 위해 토큰을 발급할 수 있다면 aud를 반드시 넣어야 하고, 수신자는 aud가 없거나 자신과 관계없으면 반드시 거부해야 합니다.** 같은 3.8절은 iss가 있으면 서명에 쓴 키가 정말 그 발급자의 키인지 확인하라고 요구합니다.

정리하면, 표준은 "클레임을 꼭 넣어라"보다 "넣었으면 반드시 맞춰 보라", 그리고 "수신자가 여럿이면 aud는 필수"라는 쪽에 무게를 둡니다.

## 같은 키를 쓰는 서비스가 둘 이상이면 aud가 경계선입니다

aud의 역할은 서비스가 하나일 때는 잘 안 보입니다. 인증 서버도 하나, API도 하나라면 이 토큰이 어디로 가야 하는지 헷갈릴 일이 없으니까요. 문제는 서비스가 늘어날 때 생깁니다.

작은 팀에서 흔한 변화는 이렇습니다. 처음에는 모놀리스 하나가 로그인과 API를 다 처리합니다. 그러다 정산이나 관리자 기능을 별도 서비스로 떼어 내고, 인증은 기존 서버를 그대로 쓰기로 합니다. 키도 새로 만들 이유가 없으니 같은 키쌍을 씁니다. 이때 토큰에 aud가 없거나, 있어도 아무도 검사하지 않으면 **모든 서비스가 서로의 토큰을 받아 주는 상태**가 됩니다.

여기서 생기는 문제를 구체적으로 적어 보면 다음과 같습니다.

- 권한이 약한 서비스(예: 사용자 대시보드)용 토큰으로 권한이 센 서비스(예: 관리자 API)를 호출할 수 있습니다. scope 같은 커스텀 클레임으로 막고 있더라도, 서비스마다 scope 이름 규칙이 다르면 우연히 통과하는 경우가 생깁니다.
- 외부 협력사에 내준 토큰이 내부 API에서도 통합니다.
- 한 서비스의 로그에 토큰이 남았을 때, 그 토큰의 영향 범위가 그 서비스 하나로 끝나지 않습니다.

aud를 넣고 검사하면 토큰의 쓸모가 처음부터 정해진 수신자로 묶입니다. 정산 API용 토큰은 주문 API에서 거부되고, 그 반대도 마찬가지입니다.

aud 값은 무엇으로 정하면 좋을까요. 나는 **API의 정식 기본 URL이나 고정된 식별자 문자열** 하나를 정해 두고, 그 값을 설정 파일 한곳에서만 읽게 하는 방식을 기본으로 씁니다. 표준이 값을 강제하지는 않지만, 환경(개발·스테이징·운영)마다 다른 값을 써야 스테이징 토큰이 운영에서 통하는 사고도 같이 막을 수 있습니다.

iss도 같은 맥락입니다. 사내에 인증 서버가 하나뿐이라면 iss 비교가 크게 의미 없어 보일 수 있습니다. 하지만 외부 로그인 제공자를 붙이거나, 테스트용 발급기를 따로 두는 순간 "이 토큰을 누가 발급했나"가 중요해집니다. 특히 여러 발급자의 공개키를 한꺼번에 키 세트로 들고 있는 구조라면, 키가 맞는 것만으로는 어느 발급자의 토큰인지 보장되지 않습니다. RFC 8725 3.8절이 iss와 키의 소유 관계를 확인하라고 따로 적어 둔 이유입니다.

![봉인, 발신 도장, 주소 라벨을 세 단계로 확인하는 문지기 일러스트](/images/tistory/jwt-iss-aud-claim-validation/2.jpg)

*일러스트: 봉인(서명), 발신 도장(iss), 받는 곳 주소(aud)를 따로 확인하는 검증 단계*

## Node.js jose로 iss·aud까지 검증하는 코드

Node.js에서는 `jose` 라이브러리의 `jwtVerify`가 표준적인 선택입니다. 공식 문서 기준으로 `issuer`, `audience` 옵션은 "기대하는 클레임 값"이고, **옵션을 넘기면 해당 클레임이 반드시 있어야 합니다.** 반대로 옵션을 넘기지 않으면 그 클레임은 보지 않습니다.

먼저 서명만 확인하는 코드가 어떤 결과를 내는지 보겠습니다. 정산 API용으로 발급된 토큰을 옵션 없이 검증한 결과입니다.

```js
import { jwtVerify } from 'jose';

// 정산 API용(aud: https://api.billing.example.com)으로 발급된 토큰
const { payload } = await jwtVerify(tokenForBilling, publicKey);
console.log(payload.aud); // https://api.billing.example.com — 에러 없이 통과
```

주문 API가 이 코드를 쓰고 있다면, 정산 API용 토큰을 그대로 받아 줍니다. 서명은 진짜이고 만료도 안 됐으니까요.

같은 토큰을 기대값과 함께 검증하면 결과가 달라집니다. 실제 서비스 코드에 가까운 형태로 쓰면 이렇습니다.

```js
import { createRemoteJWKSet, jwtVerify, errors } from 'jose';

const ISSUER = 'https://auth.example.com';
const AUDIENCE = 'https://api.orders.example.com';
const JWKS = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks.json`));

export async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: ISSUER,          // iss가 없거나 다르면 거부
    audience: AUDIENCE,      // aud가 없거나 AUDIENCE를 포함하지 않으면 거부
    algorithms: ['RS256'],   // 허용할 서명 알고리즘을 명시
    clockTolerance: 30,      // exp·nbf에 30초 여유
    requiredClaims: ['exp'], // exp 없는 토큰은 거부
  });
  return payload;
}

export async function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  if (!token) return res.status(401).end();
  try {
    req.auth = await verifyAccessToken(token);
    return next();
  } catch (err) {
    if (err instanceof errors.JWTExpired) {
      return res.status(401).json({ error: 'token_expired' });
    }
    // 서명 실패, iss·aud 불일치 등은 원인을 응답에 자세히 노출하지 않는다
    return res.status(401).json({ error: 'invalid_token' });
  }
}
```

정산 API용 토큰을 이 함수에 넣으면 `JWTClaimValidationFailed` 에러가 나고, 에러 객체의 `claim`은 `aud`, 메시지는 `unexpected "aud" claim value`였습니다. 원인을 로그로 남기고 싶다면 이 `claim` 값을 서버 로그에만 기록하고, 클라이언트 응답에는 일반적인 실패 코드만 주는 편이 안전합니다.

옵션 하나하나에 이유가 있습니다.

**`requiredClaims: ['exp']`**: jose는 exp가 **있으면** 만료를 검사하지만, 없으면 그냥 통과시킵니다. 실제로 exp 없이 발급한 토큰을 이 옵션 없이 검증하면 에러 없이 통과했고, 옵션을 넣으면 `missing required "exp" claim`으로 거부됐습니다. 발급 쪽 실수로 exp가 빠진 토큰이 나가면 사실상 영원히 유효한 토큰이 되니, 받는 쪽에서 막아 두는 게 맞습니다.

**`algorithms`**: 지정하지 않으면 키에 맞는 알고리즘을 모두 받습니다. jose는 `alg: "none"` 토큰을 어떤 경우에도 받지 않지만, 우리 서비스가 쓰는 알고리즘을 명시해 두면 키 형식이 바뀌거나 키 세트에 다른 종류의 키가 섞였을 때 생길 수 있는 혼선을 줄일 수 있습니다. RFC 7519 7.2절도 서명이 맞더라도 쓰인 알고리즘이 애플리케이션이 받아들일 수 있는 것이 아니면 거부해야 한다고 적고 있습니다.

**`audience`에 배열을 넘기는 경우**: jose 소스를 보면 옵션에 배열을 넘겼을 때는 토큰의 aud가 그 값 **중 하나라도** 포함하면 통과합니다. API 하나가 옛 식별자와 새 식별자를 잠시 같이 받아야 하는 이전 기간에는 편하지만, 서로 다른 서비스의 식별자를 한 배열에 몰아넣으면 aud 검사의 의미가 사라집니다.

여기에 하나 더 붙일 수 있는 것이 `typ` 옵션입니다. RFC 8725 3.11절은 종류가 다른 JWT가 서로 혼동될 수 있다면 헤더의 `typ`으로 명시적인 타입을 붙이고 검증하라고 권장합니다. 예를 들어 액세스 토큰은 `at+jwt`, 로그인 결과로 주는 ID 토큰은 다른 타입으로 구분해 두면, ID 토큰을 액세스 토큰 자리에 넣는 혼동을 막을 수 있습니다. jose에서는 `typ: 'at+jwt'`처럼 옵션을 주면 헤더 값이 다를 때 `unexpected "typ" JWT header value`로 거부합니다.

## Laravel에서는 라이브러리마다 기본 동작이 다릅니다

PHP 쪽은 어떤 라이브러리를 쓰느냐에 따라 챙길 부분이 달라집니다. Laravel 프로젝트에서 직접 JWT를 다룰 때 자주 쓰는 두 가지를 보겠습니다.

### firebase/php-jwt: iss·aud는 직접 비교해야 합니다

`firebase/php-jwt`의 `JWT::decode`는 서명을 확인한 뒤 nbf, iat, exp를 검사합니다. 소스를 보면 시간 검사는 각각 "클레임이 있을 때만" 동작하고, iss와 aud를 기대값과 비교하는 코드는 없습니다. README 예시에 iss와 aud가 들어간 페이로드가 나오지만, 그건 발급 예시일 뿐 decode가 그 값을 검사한다는 뜻이 아닙니다.

실제로 정산 API용 aud가 들어간 토큰을 `JWT::decode`에 넣으면 에러 없이 통과했고, 돌려받은 객체의 aud에는 정산 API 주소가 그대로 들어 있었습니다. 그래서 decode 뒤에 직접 비교하는 단계를 붙여야 합니다.

```php
<?php

use Firebase\JWT\JWT;
use Firebase\JWT\Key;

function verifyAccessToken(string $jwt, string $publicKey): object
{
    JWT::$leeway = 30; // exp·nbf·iat 시계 오차 허용(초)
    $claims = JWT::decode($jwt, new Key($publicKey, 'RS256')); // 서명 + 시간 클레임

    if (($claims->iss ?? null) !== config('auth.jwt.issuer')) {
        throw new UnexpectedValueException('unexpected iss');
    }

    $aud = (array) ($claims->aud ?? []); // 문자열 하나든 배열이든 배열로
    if (! in_array(config('auth.jwt.audience'), $aud, true)) {
        throw new UnexpectedValueException('unexpected aud');
    }

    if (! isset($claims->exp)) {
        throw new UnexpectedValueException('missing exp');
    }

    return $claims;
}
```

`(array)` 변환은 RFC 7519가 aud를 문자열 하나 또는 배열로 허용하기 때문에 넣은 것입니다. `in_array`의 세 번째 인자 `true`는 엄격 비교로, 문자열이 아닌 값이 들어왔을 때 느슨한 비교로 통과하는 일을 막습니다. 문자열 하나와 배열 두 가지 형태로 각각 테스트했을 때, 우리 aud가 포함된 배열은 통과하고 다른 서비스의 aud만 있는 토큰은 `unexpected aud`로 거부됐습니다.

`JWT::$leeway`는 정적 속성이라 프로세스 전체에 적용된다는 점도 알아 두면 좋습니다. 테스트 코드에서 값을 바꾸고 되돌리지 않으면 다른 테스트 결과가 달라질 수 있습니다.

이 함수를 Laravel 미들웨어에서 쓰면 다음 정도가 됩니다.

```php
<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class VerifyAccessToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();
        if (! $token) {
            abort(401);
        }

        try {
            $claims = verifyAccessToken($token, config('auth.jwt.public_key'));
        } catch (Throwable $e) {
            report($e); // 원인은 서버 로그에만
            abort(401);
        }

        $request->attributes->set('jwt_claims', $claims);

        return $next($request);
    }
}
```

`config('auth.jwt.*')` 값은 예시를 위한 이름이니 프로젝트 설정 구조에 맞게 바꾸면 됩니다. 중요한 건 **기대하는 iss와 aud가 코드 곳곳에 문자열로 흩어지지 않고 설정 한곳에서 나온다**는 점입니다.

### lcobucci/jwt: 제약 조건을 빠짐없이 넘겨야 합니다

`lcobucci/jwt`는 검증을 "제약 조건(constraint)" 단위로 나눠 둡니다. 공식 문서에 나오는 것 중 이 글과 관련된 것은 다음과 같습니다.

- `SignedWith`: 기대한 서명 방식과 키로 서명됐는지
- `IssuedBy`: iss가 기대값 목록에 있는지
- `PermittedFor`: aud에 기대값이 들어 있는지
- `StrictValidAt`: iat·nbf·exp가 **있어야 하고** 유효해야 함(여유 시간 설정 가능)
- `LooseValidAt`: iat·nbf·exp가 **있을 때만** 검사

이 라이브러리는 내가 넘긴 제약 조건만 검사합니다. `SignedWith`만 넘기면 서명만 보고, `PermittedFor`를 빼먹으면 aud는 보지 않습니다.

```php
<?php

use Lcobucci\Clock\SystemClock;
use Lcobucci\JWT\Validation\Constraint\IssuedBy;
use Lcobucci\JWT\Validation\Constraint\PermittedFor;
use Lcobucci\JWT\Validation\Constraint\SignedWith;
use Lcobucci\JWT\Validation\Constraint\StrictValidAt;
use Lcobucci\JWT\Validation\RequiredConstraintsViolated;

$token = $config->parser()->parse($jwt);

try {
    $config->validator()->assert(
        $token,
        new SignedWith($config->signer(), $config->verificationKey()),
        new IssuedBy('https://auth.example.com'),
        new PermittedFor('https://api.orders.example.com'),
        new StrictValidAt(SystemClock::fromUTC(), new DateInterval('PT30S')),
    );
} catch (RequiredConstraintsViolated $e) {
    // $e->violations()에 실패한 제약 조건이 모두 담긴다
    abort(401);
}
```

`assert`는 모든 제약 조건을 다 돌려 본 뒤 실패한 것을 모아서 예외로 던집니다. 정산 API용 토큰을 이 코드에 넣었을 때 위반 목록에는 `The token is not allowed to be used by this audience` 하나가 담겼습니다. 시간 클레임이 반드시 있어야 하는 토큰이라면 `LooseValidAt` 대신 `StrictValidAt`을 쓰는 편이 jose의 `requiredClaims: ['exp']`와 같은 효과를 냅니다.

## exp·nbf 시계 오차, 몇 초까지 봐줄까

토큰을 발급하는 서버와 검증하는 서버의 시계는 완벽하게 같지 않습니다. 발급 서버 시계가 조금 빠르면, 방금 발급한 토큰의 nbf나 iat가 검증 서버 기준으로 "아직 미래"가 됩니다. 반대로 검증 서버 시계가 빠르면 만료 직전 토큰이 조금 일찍 거부됩니다.

RFC 7519는 exp와 nbf 모두에 "보통 몇 분을 넘지 않는 작은 여유"를 허용할 수 있다고 적고 있고, firebase/php-jwt README도 같은 이유로 leeway를 몇 분 이내로 두라고 권합니다. 라이브러리마다 이름만 다릅니다.

| 라이브러리 | 옵션 | 적용 범위 |
| --- | --- | --- |
| jose (Node.js) | `clockTolerance` (초 또는 "5 seconds" 같은 문자열) | nbf·exp, maxTokenAge를 쓸 때 iat |
| firebase/php-jwt | `JWT::$leeway` (초, 정적 속성) | nbf·iat·exp |
| lcobucci/jwt | `StrictValidAt`·`LooseValidAt`의 두 번째 인자 `DateInterval` | iat·nbf·exp |

실제로 만료된 지 10초 지난 토큰을 여유 30초로 검증하면 통과했고, 여유 0으로 검증하면 jose는 `JWTExpired`, php-jwt는 `ExpiredException`을 던졌습니다. 여유 시간은 이렇게 **만료를 늦추는 효과**가 있다는 걸 기억해 두어야 합니다.

얼마로 잡을지는 이렇게 판단합니다.

- 서버들이 NTP로 시계를 맞추고 있다면 시계 차이는 보통 크지 않습니다. 나는 **30초~1분**을 기본값으로 둡니다.
- 액세스 토큰 유효 시간이 짧을수록(예: 5분) 여유 시간의 비중이 커집니다. 5분짜리 토큰에 5분 여유를 주면 사실상 유효 시간이 두 배가 됩니다.
- 거부 로그에서 nbf나 iat 관련 실패가 반복된다면 여유 시간을 늘리기 전에 발급 서버의 시계 동기화부터 확인합니다. 여유 시간을 늘리는 건 증상을 덮는 쪽에 가깝습니다.

![시계 바늘이 조금씩 다른 두 서버 사이에 놓인 모래시계 일러스트](/images/tistory/jwt-iss-aud-claim-validation/3.jpg)

*일러스트: 서버마다 조금씩 다른 시계와, 그 차이를 메워 주는 짧은 여유 시간*

## 검증 코드를 넣기 전에 발급 쪽에서 먼저 맞출 것

받는 쪽 검증만 강화하면, 지금까지 발급된 토큰 중 aud가 없는 것들이 한꺼번에 거부됩니다. 운영 중인 서비스에 aud 검증을 새로 붙일 때는 순서가 중요합니다.

1. **발급 쪽에서 aud를 넣기 시작합니다.** 클라이언트가 어느 API용 토큰을 요청하는지에 따라 aud를 정하는 게 원칙입니다. 처음에는 서비스별로 aud 값만 정해서 넣고, 받는 쪽은 아직 검사하지 않습니다.
2. **기존 토큰이 다 만료될 때까지 기다립니다.** 액세스 토큰 유효 시간만큼, 리프레시 토큰으로 다시 발급받는 구조라면 리프레시 주기까지 고려합니다.
3. **받는 쪽에서 aud 불일치를 로그로만 남겨 봅니다.** 거부하지 않고 "거부했을 토큰"이 얼마나 되는지, 어느 클라이언트에서 오는지 확인합니다. 예상하지 못한 호출 경로가 여기서 드러나는 경우가 많습니다.
4. **거부로 전환합니다.** 로그로 확인한 경로를 정리한 다음 실제로 401을 돌려줍니다.

이 과정을 건너뛰고 한 번에 검증을 켜면, 다른 팀의 배치 작업이나 오래된 모바일 앱 버전처럼 미처 몰랐던 호출자가 한꺼번에 깨집니다. 이건 보안을 강화한 결과가 아니라 장애가 됩니다.

서비스 사이에서 토큰을 전달하는 구조도 같이 점검해야 합니다. A 서비스가 사용자 토큰을 그대로 B 서비스에 넘기고 있었다면, aud 검증을 켜는 순간 B는 그 토큰을 거부합니다. 이 경우는 A가 B용 토큰을 따로 받아 오는 구조로 바꾸는 게 맞습니다. 바꿔치기 공격을 막는다는 건 결국 "다른 수신자용 토큰을 들고 오는 것"을 막는 것이고, 정상적인 서비스 간 호출도 같은 규칙을 따라야 합니다.

## 리뷰할 때 쓰는 JWT 검증 체크리스트

JWT 검증 코드를 리뷰하거나 새로 붙일 때 나는 아래 항목을 순서대로 확인합니다.

- [ ] 서명 검증에 쓰는 키가 정말 그 발급자의 키인가 (여러 발급자의 키를 섞어 들고 있지 않은가)
- [ ] 허용 알고리즘을 명시했는가 (`algorithms`, `new Key(..., 'RS256')`, `SignedWith`)
- [ ] iss를 기대값과 비교하는가
- [ ] aud를 기대값과 비교하고, 문자열과 배열 두 형태를 다 처리하는가
- [ ] aud 기대값이 환경(개발·스테이징·운영)마다 다른가
- [ ] exp가 없는 토큰을 거부하는가 (`requiredClaims`, `StrictValidAt`, 직접 확인)
- [ ] 시계 오차 여유가 몇 분을 넘지 않고, 토큰 유효 시간에 비해 지나치게 크지 않은가
- [ ] 종류가 다른 토큰(액세스·ID·초대 링크용 등)이 서로 혼동될 수 있다면 `typ`으로 구분하는가
- [ ] 검증 실패 원인은 서버 로그에만 남기고, 응답에는 일반적인 실패 코드만 주는가
- [ ] 서비스 사이에서 사용자 토큰을 그대로 전달하는 경로가 없는가

목록을 보면 대부분이 라이브러리 옵션 한 줄입니다. 그런데 그 한 줄이 빠지면 앞에서 본 것처럼 에러 없이 조용히 통과합니다. JWT 검증에서 가장 위험한 상태는 실패하는 코드가 아니라 **아무것도 묻지 않고 성공하는 코드**라는 게, 이 체크리스트를 쓰게 된 이유입니다.

세션과 JWT 가운데 무엇을 고를지부터 고민 중이라면 [JWT vs 세션 인증, 실무에서 고르는 기준](/posts/jwt-vs-session-auth-practical-guide/)을, 토큰을 브라우저 어디에 둘지가 궁금하다면 [JWT를 localStorage에 둘까 쿠키에 둘까](/posts/jwt-localstorage-vs-cookie/)를 함께 보면 앞뒤가 이어집니다.

## 참고한 문서

- [RFC 7519 — JSON Web Token (JWT)](https://www.rfc-editor.org/rfc/rfc7519)
- [RFC 8725 — JSON Web Token Best Current Practices](https://www.rfc-editor.org/rfc/rfc8725)
- [jose — jwtVerify()](https://github.com/panva/jose/blob/main/docs/jwt/verify/functions/jwtVerify.md)
- [jose — JWTVerifyOptions](https://github.com/panva/jose/blob/main/docs/jwt/verify/interfaces/JWTVerifyOptions.md)
- [firebase/php-jwt — README](https://github.com/firebase/php-jwt)
- [firebase/php-jwt — src/JWT.php](https://github.com/firebase/php-jwt/blob/main/src/JWT.php)
- [lcobucci/jwt — Validating tokens](https://github.com/lcobucci/jwt/blob/5.6.x/docs/validating-tokens.md)
- [lcobucci/jwt — Configuration](https://github.com/lcobucci/jwt/blob/5.6.x/docs/configuration.md)
