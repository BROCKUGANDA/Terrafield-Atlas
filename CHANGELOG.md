# Changelog

## [0.7.0](https://github.com/BROCKUGANDA/Terrafield-Atlas/compare/v0.6.0...v0.7.0) (2026-12-05)


### Features

* **ci:** move self-hosted runner to OchCloud block storage ([1cdb950](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/1cdb950662b62f091d3471e9609c9b9474cd612b))
* **sources:** add layer catalog + compare year for temporal exploration ([be0d5a1](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/be0d5a13e253972c122218f68386c66d12ccf495))
* **sources:** add temporal exploration year selector ([3161526](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/3161526972c42d93214e83921de56e54a9ab2dc5))
* **sources:** render SourceStatusBadge in status column ([82ff647](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/82ff647a19e7e2e84438ab0ad4802c7550102d29))
* **ws12:** validate edge case register in CI ([6cdf3f1](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/6cdf3f1138c30dcd2ab3e2873375335d355a91b4))
* **ws1:** design-system themes, shared states, permission-aware nav ([923af9d](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/923af9db1ef8ce6f65116fba4fbc0b13ea3a3890))
* **ws2:** provider contract, POWER reference adapter, dataset catalog ([5e8f94d](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/5e8f94d3c45c5bd130af16a2ec202a56ba3dee24))
* **ws2:** route POWER ingestion through provider contract ([4ae1e26](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/4ae1e266599e9ddfca6364783d3206149231fcba))
* **ws6:** preserve market price type and provenance ([8a77327](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/8a77327bc2670cad34451899baabea112bb2740a))
* **ws7:** support community public consent withdrawal ([b3eb5d6](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/b3eb5d6603ef444f747fdc33b3f378bbc88449de))


### Bug Fixes

* **ci:** limit app role to RLS isolation tests ([960b972](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/960b972883acf99f857ac2188e422fe46b7df46e))
* **ci:** restore org bootstrap RLS and harden upload/offline paths ([7c5e7e0](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/7c5e7e0fc7af0cf493f5c1201b0a6fe222bb36b3))
* **ci:** scope tenant role to RLS-ready suites ([72fc780](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/72fc78007b4477082b80c9853de15e3de509bef9))
* **ci:** use dynamic host ports for test dependencies ([fbb460a](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/fbb460aadef12d8c89525a82b9a459e1ef719901))
* **integration:** schema drift, tenant CI env, raster fixture ([cb6d254](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/cb6d254a30b1252abec2125b33ad40366a3a278c))
* **rls:** make tenant-scoped integration path work on disposable schemas ([7b80180](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/7b8018000b555278af7f3ef151c466177cd914b4))
* **source-health test:** isolate FIRMS probe status per iteration ([a5ccc6a](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/a5ccc6ad589b4d50bad4413969c5d73ae2594a9e))
* **test:** isolate integration suites by process ([54ac184](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/54ac1840666cbb6e0d909c32e271c168aa4369b2))
* **ws4:** account for holes in field centroids ([6762883](https://github.com/BROCKUGANDA/Terrafield-Atlas/commit/67628833e46be951243f17e2aea530cba95b35da))
