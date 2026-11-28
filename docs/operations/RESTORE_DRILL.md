# PostgreSQL restore drill

Run only against a disposable database whose name explicitly contains `terrafield_test` or `terrafield_drill`.

```bash
RESTORE_DRILL_DATABASE_URL='postgresql://vader@127.0.0.1:55434/terrafield_test' bun run test:restore
```

The script:

1. Refuses unexpected database names.
2. Creates a uniquely named disposable drill database.
3. Takes a real custom-format `pg_dump`.
4. Restores with `pg_restore --no-owner --no-privileges`.
5. Compares migration count and public table count.
6. Drops the drill database and removes the temporary artifact.

CI runs this gate after integration tests. A successful command proves the database dump can be restored and basic schema counts match; it does not prove object-storage, Redis, Caddy certificate or Grafana recovery. Those require separate volume backups and drills.
