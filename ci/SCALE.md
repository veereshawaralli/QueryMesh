# Phase 31 capacity and coverage

## Published data

The pinned [botocore 1.45.8 release](https://pypi.org/project/botocore/1.45.8/) supplies the AWS service models. The repository includes the [license](../mesh/data/LICENSE.txt) and [notice](../mesh/data/NOTICE). The importer checks the wheel digest and takes the latest model for each service. It extracts descriptions with at least 40 characters. There were 253,509 distinct named records. Keeping one copy per case-folded description left 193,099 entries from 459 services. The release adds 91,099 fields to the earlier snapshot and removes the sampling cap. The 100 hand-written guides and five directories of external links are counted separately.

| Content | Count |
| --- | ---: |
| Operations | 18,329 |
| Types | 37,494 |
| Fields | 137,276 |
| Total | 193,099 |

The release version is `29b56e303a0d5481a4e3`. Its three shards contain 64,255, 64,433 and 64,411 entries. Every title has a stable service, kind and identifier. The release test reads all records, checks description uniqueness and verifies file digests. Use `python -m pipeline.build` on Linux with Python 3.12 and the cached wheel or network access to PyPI. Run `python -m pipeline.operations`, then `OPENBLAS_NUM_THREADS=1 python -m pipeline.vectors --aws-only` with the dependencies in the roadmap. Rebuild the client and run the release checks before publishing a new snapshot.

## Local measurements

| Build | Records | Wall seconds | Peak RSS KiB | Pack bytes |
| --- | ---: | ---: | ---: | ---: |
| Pinned SDK, cached wheel | 193,099 | 38.68 | 239,972 | 25,142,066 |
| Temporary synthetic fixture | 1,000,000 | 70.38 | 494,788 | 19,936,592 |

These single-run measurements cover the Python index builder, including input parsing or fixture generation. They exclude the separate semantic training step and browser assets. Production AWS vectors add 4,006,958 bytes. Both builds ran on the same shared Linux environment.

## Million-record capacity check

Run `python -m ci.capacity` in a separate process. The fixture uses short, repetitive generated fields and a small vocabulary to stress document identifiers. It builds in a temporary directory, verifies every entry in a high-frequency posting list, decodes the final document in each of three shards and checks retrieval by name. The three partitions held 332,524, 333,788 and 333,688 records. The builder switches from 16-bit to 32-bit document IDs when any partition would exceed 65,536 records. Readers still support the original format.

No synthetic record is served. This test does not measure semantic search, availability or production latency at one million real documents. Reaching that milestone still requires more reviewed sources and deployment benchmarks at the new size.

## Search quality after expansion

Rerunning the [same browser evaluation](QUALITY.md) on the expanded index yielded 22/24 relevant first results, 83.33% mean recall, 0.8771 nDCG@8, 0.9458 MRR@8 and 2/8 false matches. One labelled result changed position. The SQL window-function guide for “SQL rank rows inside each department” moved from fourth to fifth behind an extra AWS field. The new corpus improved coverage of AWS fields while exposing additional ambiguity in mixed collections.
