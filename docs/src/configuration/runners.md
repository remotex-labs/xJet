# Remote Runners

A remote runner runs your suites somewhere other than a local worker thread: a sandbox server, a container, another
machine, a browser, or a device. xJet still discovers, builds, and reports the suites; only the execution moves.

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
| Connect | Before the first suite, xJet calls `connect` on every runner, with a callback for the messages it sends back. |
| Dispatch | Each suite runs once on every runner. xJet sends one script per suite: the xJet runtime, the bundled spec, and a call that starts it. |
| Run | The environment runs the script. The runtime defines `describe`, `test`, `expect`, and `xJet`, runs the tests, and calls the global `dispatch(data)` with every event. |
| Report | The runner hands each message to the callback. xJet maps the positions back to your TypeScript and reports the suite with the runner name. |
| Disconnect | After the last suite, xJet calls `disconnect` on every runner. |

The runtime is self-contained: it needs no `require`, no Node.js modules, no file system, and no `console`.
The only global it requires is a `dispatch` function; it brings its own `console`, which sends logs back as events. Each event is a JSON string such as
`{ "suite": "<id>", "event": { "kind": "test", ... } }`, and the runner passes it back untouched.

::: info ⏱️ Without timers
Timers are optional, as in xJet 1.x. In an environment without `setTimeout`, such as a bare VM context that holds
only `dispatch`, tests run without timeouts, `async` tests still work, and the waits that the runtime needs fall back
to promise turns. Give the sandbox `setTimeout` and `clearTimeout` to enforce [`timeout`](file#options) and to use fake timers
and `xJet.waitFor` with real delays.
:::

## The runner

A runner is any object with the members below. Put it in `testRunners`, and add more than one to run every suite in
several environments.

| Member | Description |
| --- | --- |
| `name` | Shown next to each suite of this runner in the report, and in JUnit as the `package`. |
| `id` | Passed to `connect`, the name by default. |
| `connectionTimeout` | Milliseconds that `connect` may take, `10000` by default; `-1` waits forever. |
| `dispatchTimeout` | Milliseconds one suite may take from its dispatch to its end; `-1`, the default, waits forever. |
| `connect(onMessage, runnerId)` | Opens the connection, and calls `onMessage(data)` with each message from the environment. |
| `dispatch(suite, suiteId, path)` | Sends one suite. `suite` is the script as a `Buffer`, and `path` is the filename to run it under. |
| `disconnect()` | Optional. Closes the connection after the run. |

A runner that fails to connect fails each of its suites with the reason, such as
`The runner "sandbox" could not connect: ECONNREFUSED`, and the other runners still run.

::: tip 🗺️ Run the script under `path`
Give the script the `path` that `dispatch` receives as its filename, as `new Script(code, { filename: path })` does.
xJet maps stack traces and test locations back to your TypeScript through it.
:::

## Example: a TCP sandbox

This example runs every suite in a fresh Node.js VM context on a server. Each message, both ways, is a 4-byte
big-endian length followed by a UTF-8 JSON payload. A working copy of the three files lives in the xAnsi repository.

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

    connect(onMessage: (data: string) => void): Promise<void> {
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
                    onMessage(buffer.subarray(4, 4 + length).toString('utf8'));
                    buffer = buffer.subarray(4 + length);
                }
            });

            this.socket = socket;
        });
    }

    dispatch(suite: Buffer, suiteId: string, path: string): void {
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

function frame(text) {
    const body = Buffer.from(text, 'utf8');
    const header = Buffer.alloc(4);
    header.writeUInt32BE(body.length, 0);

    return Buffer.concat([ header, body ]);
}

async function runSuite({ suite, path, code }, send) {
    try {
        const context = createContext({
            dispatch: send, console, setTimeout, clearTimeout, setInterval, clearInterval, setImmediate, performance
        });

        await new Script(code, { filename: path }).runInContext(context);
    } catch (error) {
        send(encodeError(error, suite));
    }
}

createServer(socket => {
    const send = data => socket.writable && socket.write(frame(String(data)));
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

The suite reports its own end. `encodeError` covers the one case it cannot: an error that stops the script before the
tests start, such as a throw at the top level of a spec, which then fails that suite with the error mapped to its line.

::: warning 🧱 What the sandbox provides is all the suite sees
A VM context has only the globals you pass in. Give it what the code under test needs, such as `process.env` or
`TextEncoder`. An error that a test leaves running after its suite ended cannot be traced back to it on the server.
:::

## Coverage

`--coverage` works with runners too. The counters are built into the suite script as plain JavaScript on `globalThis`,
so the runner needs nothing extra: each suite sends its counts back with its last event, and they merge with the
others into one report. A suite that runs on several runners counts once per runner.

## Helpers

`@remotex-labs/xjet` exports three helpers for environments that build their messages themselves:

| Helper | Returns |
| --- | --- |
| `encodeEvent(suite, event)` | The JSON text of one event of a suite. |
| `encodeError(error, suite)` | The JSON text of a `done` event that fails the suite with the error, for an error thrown while running the script. |
| `decodeMessage(data)` | The suite id and event of a message, or `undefined` when it is not an xJet event. |

## See also

- [Configuration File](file)
- [Reporters](output)
- [Getting Started](../guide)
