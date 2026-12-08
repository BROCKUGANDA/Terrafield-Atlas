# Changelog

## [0.8.0](https://github.com/BROCKUGANDA/Terrafield-Atlas/compare/v0.7.0...v0.8.0) (2026-12-08)


### Features

* **ws8:** opt-in evidence-grounded model gateway and run notifier hook ([43bb642](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/43bb642507b69a7b7bc1b21b3cdfff379180c86a))


### Bug Fixes

* **a11y:** include visible YoY button text in accessible names ([1ce7da2](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/1ce7da21a5533ac28faef888fbee3250a076fb21))
* **deploy:** derive DATABASE_URL from compose when prod .env omits it ([fcb15bf](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/fcb15bf2b9c4d2780b1ab82032c6959b726b413b))
* **deploy:** make release script executable and invoke via bash ([5097b45](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/5097b451ace4883e23d9aa0b8154e60a551bbfba))
* **deploy:** transfer image tar via production disk, not tmpfs /tmp ([2181d32](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/2181d3264455799b30e34322524f7fb3fb089c19))
* **deploy:** use -f flags in COMPOSE_FILES defaults for docker compose v2 ([20fcac4](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/20fcac40fffa88ce8ef59614d07f66beb3143c45))
* **soilgrids:** allow 120s for slow point queries with single attempt ([9029bb3](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/9029bb36f0f3dd591279ffccc4afb90d19f257a3))
* **soilgrids:** keep one retry within the generous timeout bound ([d05e48f](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/d05e48f2f7f37183713fc0792b4e852af85cbce3))
* **sources:** stack the source and dataset tables as labelled cards on phones ([ac686e3](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/ac686e3836d4d5890d06be480ab17ab456cf704f))

## [0.7.0](https://github.com/BROCKUGANDA/Terrafield-Atlas/compare/v0.6.0...v0.7.0) (2026-12-06)


### Features

* **ci:** move self-hosted runner to OchCloud block storage ([1cdb950](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/1cdb950662b62f091d3471e9609c9b9474cd612b))
* **sources:** add layer catalog + compare year for temporal exploration ([be0d5a1](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/be0d5a13e253972c122218f68386c66d12ccf495))
* **sources:** add temporal exploration year selector ([3161526](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/3161526972c42d93214e83921de56e54a9ab2dc5))
* **sources:** render SourceStatusBadge in status column ([82ff647](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/82ff647a19e7e2e84438ab0ad4802c7550102d29))
* **ws10:** expose verified-only impact sums and honest evidence missingness ([01f1dbc](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/01f1dbcef61c3bb5ddb1ef090da0f9a61e9057ba))
* **ws11:** record quarantine scan verdicts for community attachments ([c512b87](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/c512b8799b6de502b88ca6286c6b3c20365dbc88))
* **ws12:** validate edge case register in CI ([6cdf3f1](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/6cdf3f1138c30dcd2ab3e2873375335d355a91b4))
* **ws12:** verify claimed existing test coverage files exist ([6a194bc](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/6a194bc1b626c728695bdd7cd39c8910e1fbc8f9))
* **ws1:** design-system themes, shared states, permission-aware nav ([923af9d](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/923af9db1ef8ce6f65116fba4fbc0b13ea3a3890))
* **ws2:** provider contract, POWER reference adapter, dataset catalog ([5e8f94d](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/5e8f94d3c45c5bd130af16a2ec202a56ba3dee24))
* **ws2:** route POWER ingestion through provider contract ([4ae1e26](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/4ae1e266599e9ddfca6364783d3206149231fcba))
* **ws2:** show dataset catalog and canonical source status badges ([645c233](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/645c233989e28b41c398cb17e64f7ba23444db29))
* **ws2:** use canonical source states in live source signs ([25ac329](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/25ac3290ad76df6b9273f65276e8228b3e4fcb64))
* **ws3:** add year-over-year date comparison controls ([bea187f](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/bea187f1f4fa964f32f7f93bdaf4d2c3c41bafef))
* **ws4:** reject field boundaries overlapping sibling fields ([f2e9a38](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/f2e9a3872a161aced98380a56dfce2ba720e936d))
* **ws5:** add published-to-closed hazard assessment lifecycle ([f7b7394](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/f7b739415f998b82113042f08fa1e345214cf3c8))
* **ws6:** add published-to-closed lifecycle for food/water assessments ([d29252a](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/d29252a17e20986fe111c7fd982597e92ab88eb0))
* **ws6:** preserve market price type and provenance ([8a77327](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/8a77327bc2670cad34451899baabea112bb2740a))
* **ws7:** allow archiving terminal community reports ([46b8f88](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/46b8f882cdc83266fd3f9bab70b036e289adfec0))
* **ws7:** support community public consent withdrawal ([b3eb5d6](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/b3eb5d6603ef444f747fdc33b3f378bbc88449de))
* **ws8:** attach evidence contract to audited intelligence results ([fc96761](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/fc96761fc7f896fcb7eb6741bfe2165775306f97))
* **ws9:** migrate legacy offline queue payloads to AES-GCM ([29232c3](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/29232c3fc6f96e9dea2658156ab729f6a3b28165))
* **ws9:** report legacy plaintext offline payloads honestly ([c065815](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/c065815d760d80bb210b47cd21181d5aff827bec))


### Bug Fixes

* **cache:** use microsecond index scores so bounded eviction is oldest-first ([718ac0c](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/718ac0ccf5deeab1f847aae62c9669895d33cee3))
* **ci:** limit app role to RLS isolation tests ([960b972](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/960b972883acf99f857ac2188e422fe46b7df46e))
* **ci:** make PostGIS integration suite green end-to-end ([2bfc808](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/2bfc80864399fd42caf35f6f28c833633e51b60f))
* **ci:** restore org bootstrap RLS and harden upload/offline paths ([7c5e7e0](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/7c5e7e0fc7af0cf493f5c1201b0a6fe222bb36b3))
* **ci:** scope tenant role to RLS-ready suites ([72fc780](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/72fc78007b4477082b80c9853de15e3de509bef9))
* **ci:** use dynamic host ports for test dependencies ([fbb460a](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/fbb460aadef12d8c89525a82b9a459e1ef719901))
* **integration:** schema drift, tenant CI env, raster fixture ([cb6d254](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/cb6d254a30b1252abec2125b33ad40366a3a278c))
* **ops:** strip SET transaction_timeout when replaying restore drills ([cd6b682](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/cd6b68256b85005fdd3e65848e5ad944df9a0c30))
* **rls:** make tenant-scoped integration path work on disposable schemas ([7b80180](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/7b8018000b555278af7f3ef151c466177cd914b4))
* **source-health test:** isolate FIRMS probe status per iteration ([a5ccc6a](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/a5ccc6ad589b4d50bad4413969c5d73ae2594a9e))
* **test:** isolate integration suites by process ([54ac184](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/54ac1840666cbb6e0d909c32e271c168aa4369b2))
* **ws2:** align dataset catalog panel with registry contract ([646b14e](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/646b14e4803103a53b3f0405b89895071f1c991f))
* **ws4:** account for holes in field centroids ([6762883](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/67628833e46be951243f17e2aea530cba95b35da))
* **ws9:** type legacy plaintext row counter with StoredPayload ([031220b](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/031220b27a744253b604ca857dbd098542385533))
