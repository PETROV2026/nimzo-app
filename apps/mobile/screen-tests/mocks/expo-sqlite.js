const { DatabaseSync } = require('node:sqlite');

exports.openDatabaseSync = () => {
  const database = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  return {
    execSync: (sql) => database.exec(sql),
    getAllSync: (sql, ...params) => database.prepare(sql).all(...params),
    getFirstSync: (sql, ...params) => database.prepare(sql).get(...params) ?? null,
    runSync: (sql, ...params) => database.prepare(sql).run(...params),
    withTransactionSync: (task) => task(),
  };
};
