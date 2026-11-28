# جرد بيانات التقييم · 2026-11-27T23:11:24Z

حالة الوثيقة: مرجعية فقط

> استعلامات SELECT فقط من قاعدة السوق. اللقطات ليست الإعلانات، وحقل التحقق من السعر لا يثبت وحده سعر صفقة مُغلقة.
> اللقطة القابلة للحساب يلزمها وسيط وP25 وP75 موجبة؛ وجود صف في منطقة لا يعني إمكان إصدار تقييم محلي لها.

**price_snapshots_schema**

```json
[{"sql":"CREATE TABLE price_snapshots (   id INTEGER PRIMARY KEY AUTOINCREMENT,   area_id INTEGER NOT NULL,   property_type TEXT NOT NULL,   transaction_type TEXT NOT NULL,   condition_type TEXT,   median_price_m2 REAL,   p25_price_m2 REAL,   p75_price_m2 REAL,   min_price_m2 REAL,   max_price_m2 REAL,   sample_count INTEGER NOT NULL DEFAULT 0,   confidence TEXT,   period TEXT NOT NULL,   calculated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, source_id INTEGER, source_url TEXT, observed_at TEXT, source_verified INTEGER NOT NULL DEFAULT 0, price_verified INTEGER NOT NULL DEFAULT 0, notes TEXT, avg_price_m2 REAL,   FOREIGN KEY (area_id) REFERENCES areas(id) )"}]
```

**areas_schema**

```json
[{"sql":"CREATE TABLE areas (   id INTEGER PRIMARY KEY AUTOINCREMENT,   name_ar TEXT NOT NULL UNIQUE,   name_en TEXT,   level TEXT,   level_ar TEXT,   description TEXT,   verified INTEGER NOT NULL DEFAULT 0,   created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,   updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP , area_type TEXT NOT NULL DEFAULT 'neighborhood', zone_patterns TEXT)"}]
```

**sources_schema**

```json
[{"sql":"CREATE TABLE sources (   id INTEGER PRIMARY KEY AUTOINCREMENT,   name TEXT NOT NULL UNIQUE,   source_type TEXT,   base_url TEXT,   description TEXT,   created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP )"}]
```

**ingestion_runs_schema**

```json
[{"sql":"CREATE TABLE ingestion_runs (   id INTEGER PRIMARY KEY AUTOINCREMENT,   source_id INTEGER NOT NULL,   started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,   finished_at TEXT,   records_found INTEGER NOT NULL DEFAULT 0,   records_added INTEGER NOT NULL DEFAULT 0,   records_updated INTEGER NOT NULL DEFAULT 0,   records_skipped INTEGER NOT NULL DEFAULT 0,   status TEXT NOT NULL DEFAULT 'started',   error_message TEXT,   notes TEXT,   FOREIGN KEY (source_id) REFERENCES sources(id) )"}]
```

**provenance_table_names**

```json
[{"name":"ingestion_runs"},{"name":"price_snapshots"},{"name":"sources"}]
```

**source_registry_metadata**

```json
[{"id":8,"name":"Manus Verified","source_type":"market_research","base_url_class":"missing"},{"id":9,"name":"سمسار طلبك","source_type":"internal_listing","base_url_class":"first_party"}]
```

**ingestion_run_totals**

```json
[{"source_id":9,"runs":1959,"first_run":"2026-10-01T00:00:00Z","last_run":"2026-11-27 22:17:45","declared_records_found":39376,"declared_records_added":89}]
```

**database_clock**

```json
[{"database_utc":"2026-11-27 23:11:26"}]
```

**rows_total**

```json
[{"rows_total":39}]
```

**areas_with_prices**

```json
[{"areas_with_prices":15}]
```

**areas_table_rows**

```json
[{"areas_table_rows":34}]
```

**listings_source9**

```json
[{"listings_source9":123}]
```

**complete_price_fields**

```json
[{"complete_price_rows":7,"areas_with_complete_prices":1,"oldest_complete_observed":"2026-09-30 23:59:55","newest_complete_observed":"2026-10-01 00:00:56","complete_under_3":2}]
```

**freshness_observed_at**

```json
[{"oldest":"2026-09-28","newest":"2026-10-01 00:00:56"}]
```

**freshness_calculated_at**

```json
[{"oldest":"2026-09-28 22:32:47","newest":"2026-10-01 00:00:56"}]
```

**rows_per_month**

```json
[{"month":"2026-10","n":6},{"month":"2026-09","n":33}]
```

**rows_last_30_days**

```json
[{"n":0}]
```

**freshness_checks**

```json
[{"observed_7d":0,"observed_90d":39,"calculated_30d":0,"missing_observed":0,"future_observed":0}]
```

**coverage_all_areas**

```json
[{"area_id":1,"snapshots":7,"complete_price_rows":7,"newest_observed":"2026-10-01 00:00:56","observed_90d":7},{"area_id":2,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":3,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":4,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":5,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":6,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":7,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":8,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":9,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":10,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":11,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":12,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":13,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":14,"snapshots":3,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":3},{"area_id":15,"snapshots":2,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":2},{"area_id":16,"snapshots":3,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":3},{"area_id":17,"snapshots":2,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":2},{"area_id":18,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":19,"snapshots":1,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":1},{"area_id":20,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":21,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":22,"snapshots":2,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":2},{"area_id":23,"snapshots":2,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":2},{"area_id":24,"snapshots":4,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":4},{"area_id":25,"snapshots":2,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":2},{"area_id":26,"snapshots":3,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":3},{"area_id":27,"snapshots":1,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":1},{"area_id":28,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":29,"snapshots":2,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":2},{"area_id":30,"snapshots":3,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":3},{"area_id":31,"snapshots":2,"complete_price_rows":0,"newest_observed":"2026-09-28","observed_90d":2},{"area_id":32,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":33,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0},{"area_id":34,"snapshots":0,"complete_price_rows":0,"newest_observed":null,"observed_90d":0}]
```

**orphan_snapshots**

```json
[{"orphan_snapshots":0}]
```

**by_source**

```json
[{"source_id":8,"snapshots":32,"areas":14,"complete_price_rows":0,"oldest_observed":"2026-09-28","newest_observed":"2026-09-28","source_verified_rows":32,"price_verified_rows":0,"price_unverified_rows":32,"source_urls_present":0},{"source_id":9,"snapshots":7,"areas":1,"complete_price_rows":7,"oldest_observed":"2026-09-30 23:59:55","newest_observed":"2026-10-01 00:00:56","source_verified_rows":7,"price_verified_rows":7,"price_unverified_rows":0,"source_urls_present":7}]
```

**legacy_field_presence**

```json
[{"source_id":8,"snapshots":32,"median_positive":0,"p25_positive":0,"p75_positive":0,"avg_positive":32,"min_positive":30,"max_positive":30,"samples_at_least_3":16,"notes_present":32},{"source_id":9,"snapshots":7,"median_positive":7,"p25_positive":7,"p75_positive":7,"avg_positive":7,"min_positive":7,"max_positive":7,"samples_at_least_3":5,"notes_present":7}]
```

**provenance_batches**

```json
[{"source_id":8,"observed_day":"2026-09-28","calculated_day":"2026-09-28","snapshots":32,"areas":14,"distinct_periods":1,"claimed_sample_sum_not_unique":105,"smallest_claimed_sample_count":1,"largest_claimed_sample_count":7},{"source_id":9,"observed_day":"2026-09-30","calculated_day":"2026-09-30","snapshots":1,"areas":1,"distinct_periods":1,"claimed_sample_sum_not_unique":49,"smallest_claimed_sample_count":49,"largest_claimed_sample_count":49},{"source_id":9,"observed_day":"2026-10-01","calculated_day":"2026-10-01","snapshots":6,"areas":1,"distinct_periods":1,"claimed_sample_sum_not_unique":24,"smallest_claimed_sample_count":2,"largest_claimed_sample_count":9}]
```

**provenance_note_signals**

```json
[{"source_id":8,"snapshots":32,"distinct_notes":32,"notes_with_link_marker":0,"notes_mention_aqarmap":0,"notes_mention_propertyfinder":0,"notes_mention_dubizzle":0,"notes_mention_olx":0,"notes_mention_manus":32,"source_url_first_party":0,"source_url_other":0},{"source_id":9,"snapshots":7,"distinct_notes":7,"notes_with_link_marker":0,"notes_mention_aqarmap":0,"notes_mention_propertyfinder":0,"notes_mention_dubizzle":0,"notes_mention_olx":0,"notes_mention_manus":0,"source_url_first_party":0,"source_url_other":7}]
```

**provenance_url_shapes**

```json
[{"source_id":8,"snapshots":32,"distinct_source_urls":0,"absolute_http_urls":0,"relative_urls":0,"opaque_references":0,"contains_site_domain":0,"contains_property_path":0,"contains_feed_path":0,"contains_github_domain":0,"contains_drive_domain":0},{"source_id":9,"snapshots":7,"distinct_source_urls":1,"absolute_http_urls":7,"relative_urls":0,"opaque_references":0,"contains_site_domain":7,"contains_property_path":0,"contains_feed_path":0,"contains_github_domain":0,"contains_drive_domain":0}]
```

**price_snapshot_trigger_count**

```json
[{"price_snapshot_triggers":0}]
```

**by_property_transaction**

```json
[{"transaction_type":"rent","property_type":"apartment","snapshots":17,"areas":13,"complete_price_rows":1,"newest_observed":"2026-10-01 00:00:56"},{"transaction_type":"rent","property_type":"office","snapshots":1,"areas":1,"complete_price_rows":1,"newest_observed":"2026-10-01 00:00:56"},{"transaction_type":"rent","property_type":"shop","snapshots":1,"areas":1,"complete_price_rows":1,"newest_observed":"2026-10-01 00:00:56"},{"transaction_type":"sale","property_type":"apartment","snapshots":15,"areas":15,"complete_price_rows":1,"newest_observed":"2026-09-30 23:59:55"},{"transaction_type":"sale","property_type":"duplex","snapshots":2,"areas":2,"complete_price_rows":0,"newest_observed":"2026-09-28"},{"transaction_type":"sale","property_type":"office","snapshots":1,"areas":1,"complete_price_rows":1,"newest_observed":"2026-10-01 00:00:56"},{"transaction_type":"sale","property_type":"shop","snapshots":1,"areas":1,"complete_price_rows":1,"newest_observed":"2026-10-01 00:00:56"},{"transaction_type":"sale","property_type":"villa","snapshots":1,"areas":1,"complete_price_rows":1,"newest_observed":"2026-10-01 00:00:56"}]
```

**sample_quality**

```json
[{"snapshots":39,"min_samples":1,"max_samples":49,"under_3":18,"from_3_to_9":20,"from_10_to_29":0,"at_least_30":1,"invalid_median":32,"invalid_p25":32,"invalid_p75":32}]
```


---

run: 46081057351 · commit: 6dc91b946b9f69dbc79c5dc1421c8cfce90e5379 · 2026-11-27T23:11:35Z
