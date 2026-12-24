# Why the owner's computer runs the modeler slowly, 2026-12-24 (`in_3365`, `in_3459`)

Intel MacBook Air (2020) running Zorin OS, kernel 6.16.9-1-t2-jammy. "Their test" is the owner's own terminal output: one core kept busy for one minute.

- Their test, automatic fan: 100 C almost throughout, 2400 falling to 2000 MHz, one sample 1100 MHz; fan 2800 to 3800 RPM of 8000. Idle: 81 to 84 C.
- Their test, fan set by hand to 6000 RPM (built-in sysfs control), right after the first runs: 100 C, 2100 MHz, two samples 1100 MHz.
- The same, fan still at 6000, after a rest: 2800 falling to 2200 MHz, no 1100 MHz sample under load, still 99 to 100 C. The owner suggested the warm case had masked the fan's effect. Rest and fan are not yet separated (no rested run on the automatic fan); the earlier "fan control is not the fix" was too soon.
- Then the automatic fan, two runs back to back (first after a rest): first 2500 to 2100 MHz with one 1100 sample, second 2100 to 1900 with two; fan 2900 to 4600 RPM.
- Averages under load (MHz, one run each, rest length not measured): rested, fan 6000: 2430; rested, automatic: 2180; heat-soaked, 6000: 1920; heat-soaked, automatic: 1880. So rest matters most, the faster fan gave about 10% when cool and nothing once hot. Conclusion: leave the fan automatic.
- Settings ruled out: intel_pstate, balance_performance, turbo on.
- From their saved files (an older build): the same unchanged rounding step took 0.19, 0.53 and 0.87 s within about 90 s; here near 0.1 s. The one-core test does not by itself explain that.
- App side, read from the code by the investigation and not yet checked again: with a section view on, releasing a drag builds the model a second time (6.2 s then 6.5 s in one saved file); the 3D view is redrawn continuously while waiting.
- The owner will not add an outside software source (`in_3459`).
- Proposed, not approved: a speed check in the app, kept on the device; look at removing the second build (results must stay identical).
