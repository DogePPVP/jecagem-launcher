# Jecagem Launcher

A lightweight desktop launcher for Minecraft: Java Edition, with a Brazilian Portuguese interface.

*[Português abaixo](#português)*

## What it does

- Installs and opens official Minecraft: Java Edition versions, downloaded directly from Mojang's servers.
- Installs Fabric, Forge and NeoForge from each project's official sources.
- Keeps worlds, resource packs and mods in a separate folder for each version.
- Saves a list of multiplayer servers and joins them directly.

## Sign-in and game ownership

- Players sign in with their own Microsoft account, on Microsoft's official login page, in their own browser (OAuth 2.0 authorization code flow with PKCE). Device code sign-in is also available.
- The launcher never sees or asks for the player's password.
- The Minecraft services API is used only to sign in, verify game ownership and read the player's profile.
- Without an account that owns the game, only the official demo can be played. Players whose ownership was already verified can keep playing without an internet connection. There is no "cracked" mode.
- The session is saved on the player's computer only when it can be encrypted with the operating system's keychain. The project has no server of its own and does not collect data.

## Status

In development.

## Running from source

Requires Node.js 20 or later and npm.

```
npm install
npm start
```

Run the tests with `npm test`.

The PVP tab installs open-source mods for 1.8.9 (Forge) and 26.4.1 (Fabric), downloaded from Modrinth. The pinned list lives in `src/pvp.json`; refresh it with `node ferramentas/pvp.js`, then test the game.

Build the Windows (`.exe`) and Debian/Ubuntu (`.deb`) installers with `npm run instaladores`. They are written to the `instaladores` folder. Building the Windows installer on Linux may require Wine.

## Disclaimer

NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.

---

## Português

Launcher leve para o Minecraft: Java Edition, com interface em português do Brasil.

- Instala e abre as versões oficiais, baixadas direto dos servidores da Mojang.
- Instala Fabric, Forge e NeoForge a partir das fontes oficiais de cada projeto.
- Guarda mundos, texturas e mods em uma pasta separada para cada versão.
- Guarda uma lista de servidores e entra direto neles.

O login é feito com a conta Microsoft do próprio jogador, na página oficial da Microsoft. O launcher não vê a senha e confere se a conta tem o jogo. Sem uma conta com o Minecraft Java, só é possível jogar a demo oficial.

O projeto está em desenvolvimento. Para abrir pelo código, instale o Node.js 20 ou mais novo e rode `npm install` e `npm start`.

Este não é um produto oficial do Minecraft. Não é aprovado pela Mojang ou pela Microsoft, nem associado a elas.
