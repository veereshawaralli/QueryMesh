from ci.benchmark import summarize


def test_tail_latency_excludes_errors_without_hiding_failures():
    samples = [(i, True, i <= 40) for i in range(1, 101)] + [(999, False, False)]
    assert summarize(samples, 2) == dict(
        requests=101,
        errors=1,
        p50=50,
        p95=95,
        p99=99,
        successful_rps=50,
        memory_hits=40,
    )
    assert summarize([(1, False, False)], 1)["p99"] is None
