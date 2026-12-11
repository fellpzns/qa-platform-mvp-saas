-- Application role. Not a superuser and not the table owner, so FORCE ROW
-- LEVEL SECURITY applies to every query it runs.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'db_app') THEN
    CREATE ROLE db_app LOGIN PASSWORD 'db_app';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE qa TO db_app;

SELECT 'CREATE DATABASE qa_test OWNER postgres'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'qa_test')\gexec

GRANT CONNECT ON DATABASE qa_test TO db_app;
