#!/bin/sh
set -eu

CONFIG_DIR=/usr/share/nginx/html
TEMPLATE="${CONFIG_DIR}/config.js.template"
TARGET="${CONFIG_DIR}/config.js"

if [ ! -f "$TEMPLATE" ]; then
  echo "Config template not found at $TEMPLATE" >&2
  exit 1
fi

# Prepare runtime configuration
cp "$TEMPLATE" "$TARGET"

API="${API_URL:-}"
if [ -z "$API" ]; then
  API="${FALLBACK_API_URL:-http://localhost:3001}"
fi

# Escape characters that sed might interpret
ESCAPED_API=$(printf '%s\n' "$API" | sed -e 's/[\/&]/\\&/g')
sed -i "s#__API_URL__#${ESCAPED_API}#g" "$TARGET"

exec "$@"

