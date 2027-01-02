import {schemaMigrations} from '@nozbe/watermelondb/Schema/migrations';

// Sol starts its own database history at version 10. An older test database
// has no upgrade path, so it is recreated empty.
export default schemaMigrations({
  migrations: [{toVersion: 11, steps: []}],
});
