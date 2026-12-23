# Overnight dispatch run

[Unmodified event stream](events.jsonl) · [Original schedule](manifest.json) · [Worker revision](https://github.com/SahilRakhaiya05/Foldline/commit/c272bb07cbbaa99a966cd024773f1130641cb304)

The worker recorded 988 events from 22 December 2026 at 17:41:08 UTC to 23 December at 07:49:39 UTC. The elapsed span was 14 hours 8 minutes 31 seconds. The largest gap was 8 hours 54 minutes 10 seconds. That gap prevents a claim of six continuous hours of activity. There were no resume events.

| Measure | Recorded result |
|---|---:|
| Scheduled orders | 38 |
| Decisions | 36 |
| Ready for human review | 27 |
| Held | 9 |
| Failed before a decision | 2 |
| Verified order and holdout pairs | 34 |
| Missing lines recovered in verified pairs | 1,254 |
| Tirion responses / errors | 66 / 13 |
| Prior styles reused | 7 |
| SonarQube OK / unavailable | 30 / 8 |

C007 and C010 recorded Chrome launch timeouts. The log does not identify the cause of the long gap. A completed worker process is insufficient evidence of continuous work.

Run **npm run audit -- evidence/night-20261222174108715**. The audit should exit nonzero with uninterruptedNight false. Only the manifest and journal are published here. The original local case folders were used to check the 34 verified order pairs. The separate [process recovery drill](../crash-1797962768507/recovery.json) documents a deliberate restart. It does not fill this gap.
