# Release Notes

The current line is `v2.1.x`. Each release of `@remotex-labs/xjet` in this line is listed below, newest first.
For the lines before it see [Earlier releases](#earlier-releases).

## v2.1.1

- **Fixed**: the [fake timers](mocks/timer#timer-handles) return a handle with `refresh`, `unref`, `ref`, `hasRef`, and `close`,
  as Node's timers do. They returned a plain number, so code that called one of these methods threw a `TypeError`.

## v2.1.0

- **Added**: [`fail(error?)`](tests/test#failing-a-test-on-purpose) takes what Jest's does. An error, such as one that a `catch` caught,
  fails the test as it is, with its type and stack, and any other value fails it formatted as `console.log` prints it.
  `fail()` and `fail('message')` work as before.

## Earlier releases

- [v2.0.x](/v2.0.x/release) - the 2.0 line (archived docs).
- [v1.5.x](/v1.5.x/release) - the 1.2 to 1.5 line (archived docs).
- [v1.1.x](/v1.1.x/release) - the 1.1 line (archived docs).
- [v1.0.x](/v1.0.x/release) - the 1.0 line (archived docs).

## See also

- [Guide](guide)
- [CLI Options](configuration/cli)
- [Configuration File](configuration/file)
