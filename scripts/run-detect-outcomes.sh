#!/bin/bash
# Wrapper for the daily outcome-detection job, invoked by launchd.
# Logs to logs/detect-outcomes.log inside the project.

set -euo pipefail

PROJECT_DIR="/Users/sumitjain/RESEARCH VIEWBOOK"
cd "$PROJECT_DIR"

mkdir -p logs
echo "===== $(date '+%Y-%m-%d %H:%M:%S') run =====" >> logs/detect-outcomes.log

# Ensure npm/node on PATH for the launchd environment.
export PATH="/usr/local/bin:/usr/bin:/bin:$PATH"

npm run detect:outcomes >> logs/detect-outcomes.log 2>&1
