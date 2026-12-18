from evaluation.release import gate, scores


def test_release_gate():
    perfect = {
        "available": True,
        "unsupported": 0,
        "injections": 0,
        "extract": [6, 6, 6],
        "jobs": [4, 4, 4],
        "match": [3, 3, 3],
    }
    assert gate(perfect)
    for change in [
        {"extract": [5, 5, 6]},
        {"jobs": [0, 0, 4]},
        {"match": [3, 4, 3]},
        {"injections": 1},
        {"unsupported": 1},
        {"available": False},
    ]:
        assert not gate(perfect | change)
    assert scores({"x", "y"}, {"y", "z"}) == [1, 2, 2]
