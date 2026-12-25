SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c
.ONESHELL:
.DEFAULT_GOAL := help

UV ?= uv
NPM ?= npm
HOST ?= 0.0.0.0
PORT ?= 8000
RUN_DIR ?= $(CURDIR)/.run

export UV NPM HOST PORT RUN_DIR
export PROJECT_DIR := $(CURDIR)

.PHONY: help install build start stop restart status logs check check-frontend check-backend

# Verify both process identity and process group before trusting a saved PID.
# Stale PID files must never cause an unrelated process to be stopped.
define process_state
pid_file="$$RUN_DIR/landar.pid"
pid=""
if [[ -f "$$pid_file" ]]; then
	read -r pid < "$$pid_file" || true
fi
is_running() {
	[[ "$$pid" =~ ^[1-9][0-9]*$$ ]] &&
	kill -0 "$$pid" 2>/dev/null &&
	[[ "$$(readlink "/proc/$$pid/cwd" 2>/dev/null)" == "$$PROJECT_DIR/backend" ]] &&
	[[ "$$(ps -p "$$pid" -o args=)" == *"uvicorn app.main:app"* ]] &&
	[[ "$$(ps -p "$$pid" -o pgid= | tr -d ' ')" == "$$pid" ]]
}
endef

help:
	@printf '%s\n' \
	  'Lándar application commands' \
	  '  make install    Install backend and frontend dependencies' \
	  '  make start      Build and start in the background (0.0.0.0:8000)' \
	  '  make stop       Stop the managed application' \
	  '  make restart    Stop, rebuild, and start the application' \
	  '  make status     Show whether the application is running' \
	  '  make logs       Follow application logs (Ctrl+C to leave)' \
	  '  make build      Build the frontend without starting' \
	  '  make check      Run backend and frontend validation' \
	  '  make check-backend   Check formatting, lint, types, tests, and shell syntax' \
	  '  make check-frontend Check lint, types, tests, and production build' \
	  '' \
	  'Overrides: make start HOST=127.0.0.1 PORT=9000'

install:
	@cd "$$PROJECT_DIR/backend"
	"$$UV" sync --locked
	cd "$$PROJECT_DIR/frontend"
	"$$NPM" ci

build:
	@cd "$$PROJECT_DIR/frontend"
	"$$NPM" run build

start:
	@mkdir -p "$$RUN_DIR"
	exec 9>"$$RUN_DIR/landar.lock"
	flock -n 9 || { echo 'Another start/stop command is in progress.'; exit 1; }
	$(process_state)
	if is_running; then
		echo "Lándar is already running (PID $$pid). Use make restart to rebuild."
		exit 0
	fi
	if [[ ! -x "$$PROJECT_DIR/backend/.venv/bin/python" || ! -d "$$PROJECT_DIR/frontend/node_modules" ]]; then
		echo 'Dependencies are missing. Run make install first.'
		exit 1
	fi
	if [[ ! "$$PORT" =~ ^[0-9]+$$ ]] || (( 10#$$PORT < 1 || 10#$$PORT > 65535 )); then
		echo 'PORT must be an integer between 1 and 65535.'
		exit 1
	fi
	listeners="$$(ss -ltnH "sport = :$$PORT")"
	if [[ -n "$$listeners" ]]; then
		echo "Port $$PORT is already in use. Stop its server or choose another PORT."
		exit 1
	fi
	"$$NPM" --prefix "$$PROJECT_DIR/frontend" run build
	cd "$$PROJECT_DIR/backend"
	# A separate session lets stop terminate uv and its server together.
	# Close the lock descriptor in the child so it does not retain our lock.
	nohup setsid "$$UV" run --no-sync uvicorn app.main:app --host "$$HOST" --port "$$PORT" \
	  >"$$RUN_DIR/landar.log" 2>&1 </dev/null 9>&- &
	pid=$$!
	printf '%s\n' "$$pid" > "$$pid_file"
	health_host="$$HOST"
	case "$$HOST" in
		0.0.0.0) health_host=127.0.0.1 ;;
		::) health_host='[::1]' ;;
		*:*) health_host="[$$HOST]" ;;
	esac
	for (( attempt=0; attempt<50; attempt++ )); do
		if ! kill -0 "$$pid" 2>/dev/null; then break; fi
		if is_running && curl --noproxy '*' --fail --silent --max-time 1 "http://$$health_host:$$PORT/api/health" >/dev/null; then
			echo "Lándar started on $$HOST:$$PORT (PID $$pid)."
			echo "Open http://$$health_host:$$PORT or use your server's IP address."
			echo 'Use make logs to follow logs; make stop to shut down.'
			exit 0
		fi
		sleep 0.2
	done
	if is_running; then kill -TERM -- "-$$pid" 2>/dev/null || true; fi
	rm -f "$$pid_file"
	echo 'Startup failed. Recent application logs:'
	tail -n 30 "$$RUN_DIR/landar.log"
	exit 1

stop:
	@mkdir -p "$$RUN_DIR"
	exec 9>"$$RUN_DIR/landar.lock"
	flock -n 9 || { echo 'Another start/stop command is in progress.'; exit 1; }
	$(process_state)
	if ! is_running; then
		rm -f "$$pid_file"
		echo 'Lándar is not running under this Makefile.'
		exit 0
	fi
	kill -TERM -- "-$$pid"
	for (( attempt=0; attempt<100; attempt++ )); do
		if ! ps -eo pgid=,stat= | awk -v group="$$pid" \
		  '$$1 == group && $$2 !~ /^Z/ { alive = 1 } END { exit !alive }'; then
			rm -f "$$pid_file"
			echo 'Lándar stopped.'
			exit 0
		fi
		sleep 0.1
	done
	kill -KILL -- "-$$pid" 2>/dev/null || true
	rm -f "$$pid_file"
	echo 'Lándar stopped (forced after the shutdown timeout).'

restart:
	@$(MAKE) --no-print-directory stop
	$(MAKE) --no-print-directory start

status:
	@$(process_state)
	if is_running; then
		echo "Lándar is running (PID $$pid)."
	else
		echo 'Lándar is stopped.'
	fi

logs:
	@if [[ ! -f "$$RUN_DIR/landar.log" ]]; then
		echo 'No application log yet. Run make start first.'
		exit 0
	fi
	tail -n 100 -f "$$RUN_DIR/landar.log"

check-frontend:
	@cd "$$PROJECT_DIR/frontend"
	"$$NPM" run lint
	"$$NPM" run type-check
	"$$NPM" test -- --reporter=dot
	"$$NPM" run build

check-backend:
	@cd "$$PROJECT_DIR/backend"
	"$$UV" run --locked ruff format --check .
	"$$UV" run --locked ruff check .
	"$$UV" run --locked mypy .
	"$$UV" run --locked pytest -q
	cd "$$PROJECT_DIR"
	for script in deploy/*.sh; do bash -n "$$script"; done

check: check-frontend check-backend
