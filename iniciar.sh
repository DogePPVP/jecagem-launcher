#!/bin/sh
# Abre o launcher Jecagem. Na primeira vez, instala o Electron nesta pasta.
cd "$(dirname "$(readlink -f "$0")")" || exit 1
[ -d node_modules/electron ] || npm install || exit 1

# Atalho no menu de aplicativos, que também dá o ícone à barra de tarefas. Acompanha a pasta se ela mudar de lugar.
if [ "$(uname)" = Linux ]; then
  atalho="${XDG_DATA_HOME:-$HOME/.local/share}/applications/jecagem-pasta.desktop"
  conteudo="[Desktop Entry]
Type=Application
Name=Jecagem (pasta)
Comment=Launcher para o Minecraft Java
Exec=\"$PWD/iniciar.sh\"
Icon=$PWD/ui/icones/jecagem-512.png
Categories=Game;
StartupWMClass=jecagem-pasta
Terminal=false"
  if [ "$(cat "$atalho" 2>/dev/null)" != "$conteudo" ]; then
    mkdir -p "${atalho%/*}" && printf '%s\n' "$conteudo" > "$atalho"
  fi
fi

exec node_modules/.bin/electron . "$@"
