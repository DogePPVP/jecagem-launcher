#!/bin/sh
# Abre o launcher Jecagem. Na primeira vez, instala o Electron nesta pasta.
cd "$(dirname "$(readlink -f "$0")")" || exit 1
[ -d node_modules/electron ] || npm install || exit 1
exec node_modules/.bin/electron . "$@"
