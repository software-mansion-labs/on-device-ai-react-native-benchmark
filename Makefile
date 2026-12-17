# Checks that need no phone and no dataset. See bench/docs/RUNNING.md.
REPORT  := bench/tools/report
SCORING := bench/tools/scoring
RPY     := $(REPORT)/.venv/bin/python -I
SPY     := $(SCORING)/.venv/bin/python -I

.PHONY: setup test test-python test-js index index-check check

setup: $(REPORT)/.venv $(SCORING)/.venv node_modules

$(REPORT)/.venv:
	cd $(REPORT) && uv venv --python 3.12 .venv && VIRTUAL_ENV=$$PWD/.venv uv pip install -r requirements.txt

$(SCORING)/.venv:
	cd $(SCORING) && uv venv --python 3.12 .venv && VIRTUAL_ENV=$$PWD/.venv uv pip install -r requirements.txt \
	  && .venv/bin/python -I fetch_assets.py

node_modules:
	npm install

test: test-python test-js

test-python:
	cd $(REPORT) && .venv/bin/python -I -m pytest -q -p no:cacheprovider
	cd $(SCORING) && .venv/bin/python -I -m pytest -q -p no:cacheprovider
	$(SPY) -m pytest -q -p no:cacheprovider bench/tools/driver/tests
	cd bench/tools/devlevel && ../report/.venv/bin/python -I validate.py

test-js:
	npm run harness:test
	npm run vision:test

# bench/results/summary.csv, plans.csv and index.json from the result files (about 3 minutes)
index:
	$(RPY) $(REPORT)/report.py index

index-check:
	$(RPY) $(REPORT)/report.py index --check

check: test index-check
