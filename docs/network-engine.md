# Network engine

The network engine helps Discord connect on networks that block it, without a VPN app. It is part of the Android loader. This document is for people who maintain, build, or test it.

Some networks read the server name at the start of a TLS connection and cut the connection off, or give wrong addresses for Discord. The engine sends that start in a way the filter can't match, and looks up addresses over HTTPS if the network's answers are wrong. If Discord can be reached directly, connections stay as they are.

It does on an unrooted phone what GoodbyeDPI does on Windows, in the way that [ByeDPI](https://github.com/hufrea/byedpi) showed: with a proxy on the device, and with nothing but normal sockets. The proxy runs inside Discord's own process, and only Discord can use it.

## What we know about Discord

- The loader is an Xposed module that runs inside Discord's own process. LSPatch or LSPosed loads it in `Application.attachBaseContext`, before Discord connects to anything.
- Discord 352.6 has three network stacks:

  | Stack | Used by | Sockets |
  | --- | --- | --- |
  | Cronet 143, which is Chromium's | `react-native-nitro-fetch` | Native, from `libcronet`. Also uses QUIC. |
  | OkHttp | React Native's WebSockets and more | `java.net.Socket` |
  | reqwest and rustls, in Rust | `liblibdiscore-rn-jsi-module` | Native |

- Voice and video use UDP from native code (`libdiscord`). The engine does not touch them.

**Veylcord 1.5 and older only hooked `java.net.Socket`.** Cronet and Rust never use it, so most of Discord's connections went out unchanged, and the engine could not work where it was needed. That is why connections go through a proxy since 1.6.

## Why it works this way

| Option | Result |
| --- | --- |
| **Proxy in the app's process** | Chosen. All three stacks support proxies, so no native code has to be changed. No VPN permission, no root, no extra app. |
| **Hooks on `java.net.Socket`** | Kept, for code that was told not to use a proxy. |
| Local `VpnService` | Rejected. It needs the system's VPN consent and a permanent notification, blocks the user's own VPN, costs battery, and needs a full TCP/IP stack in the app. |
| Hooks in the native libraries | Rejected. They would have to change the memory of three libraries that Discord updates all the time, and a mistake there crashes the app. |
| Raw sockets or a packet filter, like GoodbyeDPI | Not possible. Android only gives them to root. The proxy gets the same effects with socket options. |

A proxy opens a port on the device. It only listens on `127.0.0.1`, and before it serves a connection, it looks for the other end among the process's own sockets (`AndroidSocketTuning.isOwnConnection`). Connections from other apps are closed. At the start, the proxy connects to itself to see whether that works. If it doesn't, it stays off.

Android asks for no permission here, because the engine uses none beyond what Discord already has. The engine still asks the user before it changes anything.

## How it works

```
Application.attachBaseContext
  NetworkSupport tweak: installs the hooks, starts the engine
    Turned on before: starts the proxy, and points the network stacks to it
    Known network: apply what worked last time, then check it in the background
    Direct check works: status Disabled, connections are passed on as they are
    Direct check is blocked: ask the user once (status: Permission Required)
      Allowed: start the proxy, try methods until one passes the checks (status Active)
      Nothing works: status Unsupported Network
```

The first connections of the app wait for the first result, for 5 seconds at most. They never wait on the main thread, on a known network, or while the question is open.

A check passes only if all of this happens, with valid certificates:

1. `GET /api/v10/gateway` answers with 200.
2. The Gateway address from that answer opens a WebSocket and sends its Hello.
3. The CDN answers.

The checks send no account data. The host names in `DiscordEndpoints` are for checks only. They do not decide which connections the engine handles.

### How the network stacks find the proxy

`ProxySettings.kt` sets this up. It only affects Discord's own process.

| Stack | How |
| --- | --- |
| OkHttp, `HttpURLConnection` | They read the system properties `https.proxyHost` and `https.proxyPort` for every connection. |
| Cronet, WebView | They read the same properties when they start. Later, they read them again when their receiver for proxy changes is called. Chromium keeps that receiver for apps that want to do this. QUIC is off while a proxy is set. |
| Rust | Reads the variable `HTTPS_PROXY` once. It is only set when Discord starts with the engine turned on, because changing the environment later is not safe. That is why Discord has to restart once after the user turns the engine on. |

If the device or a VPN already has a proxy, the engine leaves it in charge and only uses the hooks.

### What the proxy does

1. It reads the `CONNECT` request, looks up the host, and connects. If there are several addresses, the first one that answers wins.
2. It reads the app's ClientHello and sends it with the method in use.
3. If the server does not answer within 3 seconds, or the connection is reset, it connects again and tries `record-split`, `record-disorder`, and `record-fake`. The app does not notice, because nothing is lost before the server's first answer.
4. It remembers what worked for that host until the network changes. If three hosts need the same other method, that method becomes the one in use.
5. Everything after the ClientHello is passed on as it is. It is encrypted, and the proxy has no key.

### Methods

`Strategy.kt` lists them. They are tried in this order, each 0.6 seconds after the one before, and the first that passes wins.

| ID | What it does |
| --- | --- |
| `record` | Splits the first TLS record in the middle of the server name. |
| `split` | Splits the first TCP segment after one byte, and in the middle of the server name. |
| `record-split` | Both, with one more cut. |
| `disorder` | Cuts the first TCP segment in the middle of the server name, and lets the first part expire on the way. The filter sees the second part first. The system sends the first part again. |
| `split-disorder` | `disorder` with one more cut after the first byte. |
| `record-disorder` | `split-disorder` with split records. |
| `fake` | Sends a decoy in place of the ClientHello. It names another server, passes the filter, and expires right before Discord's server. The system then sends the real one, which looks like a repetition to the filter. |
| `record-fake` | `fake` with split records. The decoy expires one hop earlier. |
| `record-urgent` | Split records, with one byte of TCP urgent data in between. |

The server's TLS stack gets the same handshake every time. TLS allows split records (RFC 8446, section 5.1), so encryption and certificates are not affected.

**How the decoy works without root** (`AndroidSocketTuning.sendDecoy`):

1. The decoy goes into a file in memory. `sendfile` sends it without making a copy, with a limited number of hops (`IP_TTL`).
2. After 50 ms, the engine writes the real ClientHello over the decoy in that file, and lifts the limit.
3. The server never confirms the decoy, so the system sends the same memory again. By now, it has the real ClientHello.

The decoy has to get past the filter, but not to the server. `Distances.kt` finds out how far away the server is. It opens connections with different limits and takes the lowest one that gets through.

Some filters block a server completely for a while after they have seen a name they don't like. After a search without a result, every other retry therefore skips the direct check and starts with the last method in the list.

### Secure DNS

The engine compares the network's answer for Discord with one over DNS-over-HTTPS (RFC 8484). It only switches lookups over if they share no address, or if an answer is an address that no public server can have. After a switch, all host names that Discord's process looks up go to Cloudflare, Google, or AdGuard (unfiltered). The question to the user says so, and the settings have a switch for it. Quad9 is not on the list because it dropped HTTP/1.1.

### Lifecycle

- One engine per process, and only in Discord's main process.
- A change of networks triggers a new check, 0.7 seconds after the last event.
- Three failed connections in a row trigger a new check, at most every 30 seconds, then less and less often.
- A failed result is retried after 30 seconds, then up to every 5 minutes, six times.
- In the background, only the first check after a start runs. A change of networks only switches to the profile for that network.
- While active, the engine tries the direct way again once a day, as part of a normal check. If that works, it turns itself off.
- When the user turns the engine off, new connections are direct again. The proxy keeps running for open connections, and for Rust until the next start. It passes them on as they are.
- `NetworkEngine.stop()` cancels all work, ends all threads, and leaves connections alone.

### Status

| Status | Meaning |
| --- | --- |
| Initializing | A check is running. |
| Active | A method is in use and passed the checks. |
| Disabled | Not needed, or turned off by the user. |
| Permission Required | The network blocks Discord, and the user has not answered yet. |
| Connection Failed | No internet, a sign-in page, or a problem on Discord's side. |
| Unsupported Network | The network blocks Discord, and no method works. |

Users find it in **Settings > Veylcord > Network**. Without a login, hold two fingers on the screen for 3 seconds right after Discord starts, then choose **Network Diagnostics**.

### Files

| Path | Content |
| --- | --- |
| `android/src/main/kotlin/app/veylcord/xposed/network/engine/` | The engine. Plain Kotlin without Android or Xposed, so unit tests can run it. |
| `.../engine/LocalProxy.kt` | The proxy. |
| `.../engine/Strategy.kt`, `SocketStreams.kt`, `Decoy.kt`, `Distances.kt` | The methods, and how they are sent. |
| `android/src/main/kotlin/app/veylcord/xposed/network/` | Proxy settings, hooks, system calls, dialogs, the device's network, the app's lifecycle. |
| `android/src/main/kotlin/app/veylcord/xposed/tweaks/NetworkSupport.kt` | Entry point and bridge methods (`veylcord.network.*`). |
| `bundle/src/plugins/start/settings/` | Settings screen (`VeylcordNetworkSettingScreen.tsx`, `network.ts`). |
| `files/veylcord/network.json` (device) | The user's choices. |
| `cache/veylcord/network-profiles.json` (device) | What worked on the last 16 networks, by a hash of the network's traits. |

## Security

- Certificate and host name validation stay on, for the app and for the engine's own connections. They use the platform's TLS stack and Discord's network security configuration.
- TLS runs between Discord's network stacks and the server. The proxy passes it on and can't decrypt it. The engine only reads the ClientHello, which is not encrypted, to find the server name.
- The proxy only serves Discord's own process, and only `CONNECT` requests.
- The log covers the engine's own work. It has no hosts, addresses, or account data. `EngineLog.redact` removes them from error texts as a second line of defense.
- The engine reports nothing to anyone.

## Compatibility

| Android | Support |
| --- | --- |
| 10 and above | Everything. |
| 8 and 9 | No `disorder` and no `fake` methods, because `ParcelFileDescriptor.fromSocket` would close the socket there. |
| 7 | Only secure DNS. The checks use the system's TLS stack, which writes to the file descriptor there, where the engine can't reach it. |

This table comes from reading the Android sources, not from tests on devices.

The `fake` methods need a network driver that can send memory without copying it, which nearly all can. If one can't, the server gets the decoy, the check fails, and the engine uses another method.

The engine can't help when:

- the network blocks Discord's IP addresses,
- the filter puts everything back together and also looks at repeated segments,
- the network blocks UDP, which stops voice and video.

The engine does not exist on iOS.

Local law and a network's rules may forbid getting around a block. The question to the user says to only use it where that is allowed.

## Build and test

The engine is part of the normal build. It needs no NDK and no new dependency.

```sh
./gradlew :android:assembleRelease          # the loader, engine included
./gradlew :android:testDebugUnitTest        # engine tests, among others
./gradlew :bundle:testBundle                # bundle tests
```

`NetworkEngineTest` runs the whole engine against `FakeNetwork`. That is a local server with real TLS, behind a filter that reads server names like real equipment does.

### Results so far

Tested on December 16, 2026, on a Windows computer with a direct connection to Discord:

| Test | Result |
| --- | --- |
| Unit tests of the engine and the proxy | Passed, 56 of them. The whole module has 105 |
| Chrome through the proxy, to the real Discord: API, CDN, Gateway WebSocket. Chrome has the same network stack as Cronet | Passed with `record`, `split`, `record-split`, and `record-urgent`, and with secure DNS |
| curl through the proxy, to the real Discord | Passed |
| Filter that resets or drops connections by server name (simulated) | The engine got through. The proxy also did when the filter appeared later |
| Filter that puts everything back together (simulated) | The engine reported Unsupported Network |
| Wrong DNS answers (simulated) | The engine switched to secure DNS |
| Servers with a wrong or self-signed certificate | Refused |

**Not tested yet:**

- Anything on an Android device. That includes how Cronet and Rust pick up the proxy, the check for the app's own connections, and Android's TLS library.
- `disorder` and `fake` methods. They need a Linux kernel and real hops, so they only run on a device. The engine uses a method only after it passed the checks on that network.
- A network that really blocks Discord, battery use, and IPv6.

### Test on a device before a release

1. Install on an open network. The status has to be Disabled, and Discord has to start as fast as before.
2. On a network that blocks Discord, start the app. The question has to come once. After **Turn on**, Discord has to ask for a restart, and load after it.
3. Open **Settings > Veylcord > Network**. "App proxy" has to be On, and nearly all connections have to come through the proxy. If not, one of Discord's network stacks doesn't use it.
4. Send a message, upload an image, play a video, and join a voice channel.
5. Switch from Wi-Fi to mobile data and back.
6. Leave the app for 10 minutes and come back. Then force stop it and start it again.
7. Turn the engine off and on again in the settings.
8. Repeat on Android 8 or 9, on 10, and on the newest version.
