# Remote Runners

A remote runner runs your suites somewhere other than a local worker thread: a sandbox server, a container, another
machine, or a device. xJet still finds, builds, and reports the suites, and only the execution moves.

```ts
// xJet/config.xjet.ts
import type { xJetConfig } from '@remotex-labs/xjet';
import { SandboxRunner } from './sandbox.runner';

export default {
    testRunners: [ new SandboxRunner('sandbox', 'localhost', 3000) ]
} satisfies xJetConfig;
```

```bash
node server.js   # the remote environment, in one terminal
xjet             # the run, in another
```

```text
 PASS  src/components/xterm-component.spec.ts [sandbox] (9 ms)
 PASS  src/services/shadow-service.spec.ts [sandbox] (3 ms)
```

## How it works

| Step | What happens |
| --- | --- |
| Connect | Before the first suite, xJet calls `connect` on every runner, with a callback for the events that it sends back. |
| Dispatch | Each suite runs once on every runner, as many at once as [`parallel`](file#options) allows. xJet sends one script per suite. |
| Run | The environment runs the script. The runtime defines `describe`, `test`, `expect`, and `xJet`, runs the tests, and calls the global `dispatch(data)` with every event. |
| Report | The runner hands each event to the callback, unchanged. xJet maps the positions back to your TypeScript and reports the suite with the runner's name. |
| Disconnect | After the last suite, xJet calls `disconnect` on every runner. |

The script holds four parts, in order:

1. The xJet runtime, which defines the global `__xJetRuntime`.
2. The globals that a CommonJS bundle reads: `module`, `exports`, `__filename`, `__dirname`, and `__xJetUrl`.
3. The bundled spec, at the top level, so `xJet.mock` reaches its functions as it does in a worker.
4. The call that runs the tests, which ends with the suite's last event.

Each event is a few bytes of binary data, encoded with [xStruct](https://remotex-labs.github.io/xStruct/),
which `dispatch` receives as a `Uint8Array`. The runner passes the bytes back untouched, so it never needs to understand them.

The runtime needs no `require`, no Node.js modules, and no file system. It brings its own `console`, which sends logs back
as events. It does need these globals from the environment:

| Global | Why |
| --- | --- |
| `dispatch(data)` | Receives the bytes of every event. |
| `setTimeout`, `clearTimeout` | The timeouts of tests and hooks, saved before a test can fake them. |
| `performance` | The durations of tests and suites. |
| `Buffer` | Encodes the events. |
| `setImmediate` | Optional. `xJet.flushPromises` and the async timer helpers use it, and fall back to `setTimeout` without it. |

::: warning 🧩 CommonJS only
Remote runners run the default `cjs` bundle as a script. A project that sets `build.format: 'esm'` runs locally only.
:::

## The runner

A runner is any object with the members below. Put it in `testRunners`, and add more than one to run every suite in
several environments.

| Member | Description |
| --- | --- |
| `name` | Shown next to each suite of this runner in the report, and in JUnit as the `package`. |
| `id` | Passed to `connect`, the name by default. |
| `connectionTimeout` | Milliseconds that `connect` may take, `10000` by default, where `-1` waits forever. |
| `dispatchTimeout` | Milliseconds one suite may take from its dispatch to its end, where `-1`, the default, waits forever. |
| `connect(onMessage, runnerId)` | Opens the connection, and calls `onMessage(data)` with the bytes of each event from the environment. |
| `dispatch(suite, suiteId, path)` | Sends one suite. `suite` is the script as a `Buffer`, `suiteId` a number that tags its events, and `path` the filename to run it under. |
| `disconnect()` | Optional. Closes the connection after the run. |

A suite ends when its last event arrives. It fails with the reason when the runner cannot finish it:

| Case | Result |
| --- | --- |
| `connect` throws or runs past `connectionTimeout` | Every suite of the runner fails with `The runner "sandbox" could not connect: ...`, and the other runners still run. |
| `dispatch` throws or rejects | The suite fails with `The runner "sandbox" could not run the suite: ...`. |
| No last event within `dispatchTimeout` | The suite fails with `The runner "sandbox" did not finish the suite within ... ms.` |
| The environment reports an error | The runner hands back `encodeError(error, suiteId)`, and the suite fails with that error at once. See [Helpers](#helpers). |

A [debugged](#debugging) run waits for `connect` and for each suite without either timeout.

::: tip 🗺️ Run the script under `path`
Give the script the `path` that `dispatch` receives as its filename, as `new Script(code, { filename: path })` does.
xJet maps stack traces and test locations back to your TypeScript through it.
:::

## Example: a TCP sandbox

This example runs every suite in a fresh Node.js VM context on a server.
Each message, both ways, is a 4-byte big-endian length followed by its payload.
The runner sends each suite as UTF-8 JSON, and the server sends back the bytes of each event as they are.
A working copy of these files lives in the [xAnsi](https://remotex-labs.github.io/xAnsi/) repository.

### The TCP runner

```ts
// xJet/sandbox.runner.ts
import type { Socket } from 'node:net';
import type { TestRunnerInterface } from '@remotex-labs/xjet';
import { createConnection } from 'node:net';

export class SandboxRunner implements TestRunnerInterface {
    connectionTimeout = 5000;
    dispatchTimeout = 30_000;
    private socket?: Socket;

    constructor(readonly name: string, private readonly host = 'localhost', private readonly port = 3000) {}

    connect(onMessage: (data: Uint8Array) => void): Promise<void> {
        return new Promise((resolve, reject) => {
            let buffer = Buffer.alloc(0);
            const socket = createConnection({ host: this.host, port: this.port }, () => {
                socket.off('error', reject);
                resolve();
            });

            socket.once('error', reject);
            socket.on('data', chunk => {
                buffer = Buffer.concat([ buffer, chunk ]);
                while (buffer.length >= 4 && buffer.length >= 4 + buffer.readUInt32BE(0)) {
                    const length = buffer.readUInt32BE(0);
                    onMessage(buffer.subarray(4, 4 + length)); // the bytes of one event, untouched
                    buffer = buffer.subarray(4 + length);
                }
            });

            this.socket = socket;
        });
    }

    dispatch(suite: Buffer, suiteId: number, path: string): void {
        const body = Buffer.from(JSON.stringify({ suite: suiteId, path, code: suite.toString('utf8') }), 'utf8');
        const header = Buffer.alloc(4);
        header.writeUInt32BE(body.length, 0);
        this.socket!.write(Buffer.concat([ header, body ]));
    }

    disconnect(): void {
        this.socket?.end();
    }
}
```

### The sandbox server

```js
// server.js
import { createServer } from 'node:net';
import { Script, createContext } from 'node:vm';
import { encodeError } from '@remotex-labs/xjet';

function frame(data) {
    const body = Buffer.from(data);
    const header = Buffer.alloc(4);
    header.writeUInt32BE(body.length, 0);

    return Buffer.concat([ header, body ]);
}

async function runSuite({ suite, path, code }, send) {
    try {
        const context = createContext({ dispatch: send, setTimeout, clearTimeout, setImmediate, performance, Buffer, console });
        await new Script(code, { filename: path }).runInContext(context);
    } catch (error) {
        send(encodeError(error, suite));
    }
}

createServer(socket => {
    const send = data => socket.writable && socket.write(frame(data));
    let buffer = Buffer.alloc(0);

    socket.on('data', chunk => {
        buffer = Buffer.concat([ buffer, chunk ]);
        while (buffer.length >= 4 && buffer.length >= 4 + buffer.readUInt32BE(0)) {
            const length = buffer.readUInt32BE(0);
            runSuite(JSON.parse(buffer.subarray(4, 4 + length).toString('utf8')), send);
            buffer = buffer.subarray(4 + length);
        }
    });
}).listen(3000);
```

The suite reports its own end. `encodeError` covers the case that it cannot: an error that stops the script before the
tests start, such as a throw at the top level of a spec, which then fails that suite at once with the error.

::: warning 🧱 What the sandbox provides is all the suite sees
A VM context has only the globals you pass in. Give it what the code under test needs, such as `process.env` or
`TextEncoder`. An error that a test leaves running after its suite ended cannot be traced back to it on the server.
:::

## Debugging

`xjet --debug --runner sandbox` makes a remote suite debuggable. xJet changes nothing in the runner contract:

- The script ends with its source map inline, shifted past the runtime in front of the bundle,
  and with a `sourceURL` that names the spec, so the debugger lists it under the spec's path.
  The sources are absolute `file:` URLs of your project, so breakpoints bind to the files open in your editor,
  even when the environment runs on another machine.
- Tests, hooks, `connectionTimeout`, and `dispatchTimeout` never time out, so a suite can stay paused.
- One suite runs at a time, on the runner that `--runner` names. With several runners in the config, `--debug` needs it.

Attach the debugger to the environment the way it is normally debugged:

| Environment | Attach |
| --- | --- |
| A Node.js server, such as the [sandbox](#the-sandbox-server) | Start it with `node --inspect server.js`, then attach IntelliJ IDEA or VS Code to its port. |
| A browser, through Playwright or Puppeteer | Run it with a visible window and DevTools, or attach to its remote debugging port. |
| Another machine or a container | Forward the inspector port, such as with `ssh -L 9229:localhost:9229`, then attach as above. |

A server that runs the script with `vm`, as the sandbox does, gives `path` as its `filename`, so stack traces and the debugger agree on the spec.

## Coverage

[Coverage](coverage) works with runners too. The counters are built into the suite script as plain JavaScript on `globalThis`,
so the runner needs nothing extra. Each suite sends its counts, with the source positions they count, in one event before
its last, and they merge with the others into one report. A suite that runs on several runners counts once per runner.

## Helpers

`@remotex-labs/xjet` exports three functions for runners and environments that handle the events themselves:

| Helper | Returns |
| --- | --- |
| `encodeError(error, suiteId)` | The bytes of the last event of a suite, which fails it with the error. |
| `encodeEvent(event)` | The bytes of one event. |
| `decodeEvent(data)` | The event that the bytes hold, or `undefined` when they are not an xJet event. |

```ts
import { encodeError } from '@remotex-labs/xjet';

// in a runner whose server answers later that it could not load a spec
send(encodeError(new Error('the sandbox could not load the spec'), suiteId));
```

## See also

- [Configuration File](file)
- [Reporters](output)
- [Coverage](coverage)
- [Getting Started](../guide)
