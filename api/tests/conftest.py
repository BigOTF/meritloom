def pytest_addoption(parser):
    parser.addoption(
        "--live-neon", action="store_true", help="Require live Neon checks"
    )
