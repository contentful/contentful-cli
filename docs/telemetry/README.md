# CLI telemetry

Use these commands to manage anonymous usage tracking:

```sh
contentful telemetry status
contentful telemetry disable
contentful telemetry enable
```

The CLI saves your preference in `~/.contentful-telemetry.json` and applies it across projects. You can use these commands without signing in.

Set `DISABLE_ANALYTICS=1` to turn tracking off for a single run or in CI. Any nonempty value takes precedence over the saved preference. The CLI also needs a Segment write key before it can send events. Use `contentful telemetry status` to see whether the CLI can send events.

For local development against Segment Staging, set `CONTENTFUL_CLI_SEGMENT_WRITE_KEY` to the staging source's write key. If a key is configured and there is no saved preference, tracking is on.
