import sqlite3
c = sqlite3.connect(':memory:')
print('sqlite', sqlite3.sqlite_version)
print('fts5 compile option present:',
      any('ENABLE_FTS5' in str(r) for r in c.execute('PRAGMA compile_options')))
c.execute('CREATE VIRTUAL TABLE fts_test USING fts5(x)')
c.execute("INSERT INTO fts_test VALUES('bread market rain')")
c.execute("INSERT INTO fts_test VALUES('cobbles and rain')")
print('MATCH bread:', c.execute("SELECT rowid FROM fts_test WHERE fts_test MATCH 'bread'").fetchall())
print('MATCH rain:', c.execute("SELECT rowid FROM fts_test WHERE fts_test MATCH 'rain'").fetchall())
