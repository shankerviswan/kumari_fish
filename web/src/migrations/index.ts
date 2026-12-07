import * as migration_20261207_111827_users_role from './20261207_111827_users_role';

export const migrations = [
  {
    up: migration_20261207_111827_users_role.up,
    down: migration_20261207_111827_users_role.down,
    name: '20261207_111827_users_role'
  },
];
