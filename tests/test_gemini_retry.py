"""How long the Gemini client waits after a 429."""

from app.agent.gemini import _retry_delay, is_daily_limit


def test_uses_the_wait_gemini_asks_for():
    assert _retry_delay('{"retryDelay": "23s"}') == 23
    assert _retry_delay("Quota exceeded. Please retry in 41.5s.") == 41.5


def test_backs_off_when_no_wait_is_given():
    assert [_retry_delay("Resource exhausted", n) for n in range(3)] == [15, 30, 45]


def test_daily_limit_is_not_retried():
    assert _retry_delay('{"quotaId": "GenerateRequestsPerDayPerProject", "retryDelay": "20s"}') is None


def test_recognises_the_real_daily_limit_message():
    body = "description: Generate content requests per day limit exceeded on Free Tier. Please retry in 3h44m38.1s."
    assert is_daily_limit(body) and _retry_delay(body) is None
    assert not is_daily_limit("Generate content requests per minute limit exceeded. Please retry in 23s.")
